//! Offline speech recognition using the prebuilt whisper.cpp `whisper-cli.exe`.
//! The binary and the ggml model are downloaded on first use into the app data
//! directory (nothing large is bundled or committed). Both are pinned by SHA-256.

use crate::install::{self, ArchiveKind, Bundle, Busy, FileSpec};
use crate::net::{self, Http, Pinned};
use base64::Engine;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

/// whisper.cpp Windows x64 CPU build. The asset behind this tag has been re-uploaded before,
/// so the hash (not the tag) is what pins the exact build.
const WHISPER_ZIP: Pinned = Pinned {
    url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
    size: 9_168_428,
    sha256: "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b",
};

/// Only what whisper-cli needs: the exe, whisper/ggml libraries and the CPU backends that
/// ggml picks from at runtime.
static WHISPER_BUNDLE: Bundle = Bundle {
    id: "whisper.cpp b5907 whisper-bin-x64 (sha256 ecca07b2)",
    files: &[
        FileSpec { name: "whisper-cli.exe", size: 500_736, sha256: "5d6dfed3346283b7deda6059540903c9fcffb438bdb9691dbbef8703215e74ab" },
        FileSpec { name: "whisper.dll", size: 1_315_840, sha256: "9b97c86cc0980bf630c673916b2ab7a3f8f591bc8ed59361210d21d111b61e79" },
        FileSpec { name: "ggml.dll", size: 62_464, sha256: "854b3c776bf7b5dfe12dc64206a81fece241582d49adff87346b934e1f006361" },
        FileSpec { name: "ggml-base.dll", size: 730_112, sha256: "8d39c07aa87336605b9f635a620dca54717a05ee469a0a8360a98548c13f79f0" },
        FileSpec { name: "ggml-cpu-alderlake.dll", size: 1_020_928, sha256: "ad8f82b0844638d32ae3430164253c2959c6ced3df91dfe537bf4a4659a78192" },
        FileSpec { name: "ggml-cpu-cannonlake.dll", size: 1_064_448, sha256: "ee77279108cabd969f343d59e1b276cd4865e253fd9a95ff2964a3ffc8deb1e1" },
        FileSpec { name: "ggml-cpu-cascadelake.dll", size: 1_069_056, sha256: "5fc36128c3fd4bdd9695a15a6fb107f0ddae8dfdfff5ebeb2c164cb86fab6c44" },
        FileSpec { name: "ggml-cpu-haswell.dll", size: 1_021_952, sha256: "4f73242546d21ac9d969d7f0b65b59425b6735f200a282217e4bcdb1241b7412" },
        FileSpec { name: "ggml-cpu-icelake.dll", size: 1_069_056, sha256: "0c81fb0c1eb667d16704db6769746452204765948e0acccf5a4ac0c24d48de87" },
        FileSpec { name: "ggml-cpu-sandybridge.dll", size: 1_051_136, sha256: "7359322839c10611644a5f4905ae2bf94727f0d75199f7952c0156bbc07428a4" },
        FileSpec { name: "ggml-cpu-skylakex.dll", size: 1_064_448, sha256: "1677c24c9dfc47e78af1a23151c39d7275198bc6195c6d3c6b303ab845527d48" },
        FileSpec { name: "ggml-cpu-sse42.dll", size: 854_016, sha256: "12750ca1f363f89aac65897eec07e263f529fd4935d0ee12922663c7904b95e2" },
        FileSpec { name: "ggml-cpu-x64.dll", size: 859_136, sha256: "c693e520294a5c4c664676d32a5adbd4dd4afc737abd7f722299833d46807ad1" },
    ],
};

/// ggml models from the Hugging Face repo, pinned to a commit (not `main`) and by hash.
macro_rules! hf_commit {
    () => {
        "5359861c739e955e79d9a303bcbc70fb988958b1"
    };
}
#[cfg(test)]
const HF_COMMIT: &str = hf_commit!();
macro_rules! hf_model {
    ($file:literal, $size:expr, $sha:literal) => {
        Pinned {
            url: concat!("https://huggingface.co/ggerganov/whisper.cpp/resolve/", hf_commit!(), "/", $file),
            size: $size,
            sha256: $sha,
        }
    };
}
const MODEL_TINY: Pinned = hf_model!("ggml-tiny.bin", 77_691_713, "be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21");
const MODEL_BASE: Pinned = hf_model!("ggml-base.bin", 147_951_465, "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe");
const MODEL_SMALL: Pinned = hf_model!("ggml-small.bin", 487_601_967, "1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b");

/// Largest decoded recording accepted (about 15 minutes of 16 kHz mono PCM).
const MAX_AUDIO_BYTES: usize = 30 * 1024 * 1024;
const TRANSCRIBE_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Serialize)]
pub struct WhisperStatus {
    pub supported: bool,
    pub binary: bool,
    pub model: bool,
    pub model_name: String,
    pub dir: String,
}

#[derive(Serialize, Clone)]
struct Progress {
    stage: String,
    downloaded: u64,
    total: u64,
}

fn whisper_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("whisper");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn model_asset(name: &str) -> Result<(&'static str, &'static Pinned), String> {
    match name {
        "tiny" => Ok(("tiny", &MODEL_TINY)),
        "base" => Ok(("base", &MODEL_BASE)),
        "small" => Ok(("small", &MODEL_SMALL)),
        _ => Err(format!("unsupported model '{name}'")),
    }
}

fn model_path(dir: &Path, model: &str) -> PathBuf {
    dir.join(format!("ggml-{model}.bin"))
}

fn bin_dir(dir: &Path) -> PathBuf {
    dir.join("bin")
}

/// Models are only renamed into place after their hash was verified, so the exact size is a
/// cheap and sufficient check here (hashing ~500 MB on every call would be too slow).
fn model_installed(path: &Path, asset: &Pinned) -> bool {
    std::fs::metadata(path).map(|m| m.is_file() && m.len() == asset.size).unwrap_or(false)
}

#[tauri::command]
pub fn whisper_status(app: AppHandle, model: String) -> Result<WhisperStatus, String> {
    let (model, asset) = model_asset(&model)?;
    let dir = whisper_dir(&app)?;
    let ok = install::PLATFORM_SUPPORTED;
    Ok(WhisperStatus {
        supported: ok,
        binary: ok && WHISPER_BUNDLE.is_installed(&bin_dir(&dir)),
        model: ok && model_installed(&model_path(&dir, model), asset),
        model_name: model.to_string(),
        dir: dir.to_string_lossy().to_string(),
    })
}

fn emitter(app: &AppHandle, stage: &'static str) -> impl FnMut(u64, u64) {
    let app = app.clone();
    move |downloaded, total| {
        let _ = app.emit("whisper-progress", Progress { stage: stage.into(), downloaded, total });
    }
}

/// Downloads whisper-cli and the model if missing, emitting `whisper-progress` events.
#[tauri::command]
pub async fn whisper_setup(app: AppHandle, http: State<'_, Http>, busy: State<'_, Busy>, model: String) -> Result<(), String> {
    install::ensure_supported("Speech recognition")?;
    let (model, asset) = model_asset(&model)?;
    let _guard = install::try_busy(&busy.whisper, "Speech engine setup")?;
    let dir = whisper_dir(&app)?;
    let bin = bin_dir(&dir);
    if !WHISPER_BUNDLE.is_installed(&bin) {
        let zip_path = dir.join("whisper-bin.zip");
        let result = async {
            net::download_pinned(&http.client, &WHISPER_ZIP, &zip_path, emitter(&app, "engine")).await?;
            let (z2, b2) = (zip_path.clone(), bin.clone());
            tauri::async_runtime::spawn_blocking(move || install::install_archive(ArchiveKind::Zip, &z2, &b2, &WHISPER_BUNDLE))
                .await
                .map_err(|e| e.to_string())?
        }
        .await;
        let _ = tokio::fs::remove_file(&zip_path).await;
        result?;
    }
    let mp = model_path(&dir, model);
    if !model_installed(&mp, asset) {
        net::download_pinned(&http.client, asset, &mp, emitter(&app, "model")).await?;
    }
    Ok(())
}

/// A temp file that is deleted when dropped, on every return path.
struct TempFile(PathBuf);

impl TempFile {
    fn new(dir: &Path, ext: &str) -> std::io::Result<TempFile> {
        static N: AtomicU64 = AtomicU64::new(0);
        std::fs::create_dir_all(dir)?;
        let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.subsec_nanos()).unwrap_or(0);
        let name = format!("rec-{}-{}-{nanos}.{ext}", std::process::id(), N.fetch_add(1, Ordering::Relaxed));
        Ok(TempFile(dir.join(name)))
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

fn tail(s: &str, max_chars: usize) -> String {
    let n = s.chars().count();
    s.chars().skip(n.saturating_sub(max_chars)).collect()
}

/// Runs whisper-cli on a WAV file with a timeout; the process is killed if it overruns.
async fn run_whisper(bin: &Path, model: &Path, wav: &Path, language: &str, limit: Duration) -> Result<String, String> {
    let mut cmd = tokio::process::Command::new(bin.join("whisper-cli.exe"));
    cmd.arg("-m").arg(model)
        .arg("-f").arg(wav)
        .arg("-l").arg(language)
        .args(["-nt", "-np", "-t", "4"])
        .current_dir(bin)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    let child = cmd.spawn().map_err(|e| format!("could not start speech recognition: {e}"))?;
    // On timeout the future (and the child it owns) is dropped, and kill_on_drop kills it.
    let out = tokio::time::timeout(limit, child.wait_with_output())
        .await
        .map_err(|_| format!("speech recognition took longer than {} seconds and was stopped", limit.as_secs()))?
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = tail(String::from_utf8_lossy(&out.stderr).trim(), 500);
        return Err(format!("speech recognition failed: {err}"));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// Transcribes a base64-encoded 16 kHz mono WAV in the given language ("ja", "ko").
#[tauri::command]
pub async fn transcribe(app: AppHandle, wav_base64: String, model: String, language: String) -> Result<String, String> {
    install::ensure_supported("Speech recognition")?;
    let (model, asset) = model_asset(&model)?;
    if !matches!(language.as_str(), "ja" | "ko") {
        return Err(format!("unsupported language '{language}'"));
    }
    // Reject oversized payloads before decoding them.
    if wav_base64.len() > MAX_AUDIO_BYTES.div_ceil(3) * 4 {
        return Err("the recording is too long".into());
    }
    let dir = whisper_dir(&app)?;
    let bin = bin_dir(&dir);
    let mp = model_path(&dir, model);
    if !WHISPER_BUNDLE.is_installed(&bin) || !model_installed(&mp, asset) {
        return Err("Speech engine not installed yet".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(wav_base64.as_bytes()).map_err(|e| e.to_string())?;
    drop(wav_base64);
    if bytes.len() > MAX_AUDIO_BYTES {
        return Err("the recording is too long".into());
    }
    let tmp_dir = dir.join("tmp");
    let (bin2, tmp_dir2) = (bin.clone(), tmp_dir.clone());
    let wav = tauri::async_runtime::spawn_blocking(move || -> Result<TempFile, String> {
        // Re-check the executable and DLLs we are about to run.
        WHISPER_BUNDLE.verify(&bin2, install::is_code)?;
        let wav = TempFile::new(&tmp_dir2, "wav").map_err(|e| e.to_string())?;
        std::fs::write(&wav.0, &bytes).map_err(|e| e.to_string())?;
        Ok(wav)
    })
    .await
    .map_err(|e| e.to_string())??;
    let result = run_whisper(&bin, &mp, &wav.0, &language, TRANSCRIBE_TIMEOUT).await;
    drop(wav);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn model_table_is_pinned() {
        for name in ["tiny", "base", "small"] {
            let (n, a) = model_asset(name).unwrap();
            assert_eq!(n, name);
            assert!(a.url.contains(HF_COMMIT) && a.url.ends_with(&format!("ggml-{name}.bin")));
            assert!(!a.url.contains("/main/"));
            assert_eq!(a.sha256.len(), 64);
            assert!(net::host_allowed(&url::Url::parse(a.url).unwrap()));
        }
        assert!(model_asset("large").is_err());
        assert!(model_asset("../x").is_err());
        assert!(WHISPER_BUNDLE.files.iter().any(|f| f.name == "whisper-cli.exe"));
    }

    #[test]
    fn temp_file_is_removed_on_drop() {
        let dir = std::env::temp_dir().join(format!("lj-whisper-tmp-{}", std::process::id()));
        let a = TempFile::new(&dir, "wav").unwrap();
        let b = TempFile::new(&dir, "wav").unwrap();
        assert_ne!(a.0, b.0);
        std::fs::write(&a.0, b"x").unwrap();
        let p = a.0.clone();
        drop(a);
        assert!(!p.exists());
    }

    #[test]
    fn base64_cap_matches_decoded_cap() {
        let max_b64 = MAX_AUDIO_BYTES.div_ceil(3) * 4;
        assert_eq!(base64::engine::general_purpose::STANDARD.encode(vec![0u8; MAX_AUDIO_BYTES]).len(), max_b64);
    }

    /// Full end-to-end check through the real code paths: downloads every pinned asset with the
    /// production client (redirect allow-list, size + SHA-256 pins), installs the bundles,
    /// synthesizes Japanese speech and transcribes it with whisper-cli.
    /// `cargo test -- --ignored real_downloads --nocapture` (set LJ_E2E_ALL_MODELS=1 to also
    /// fetch the base and small models, about 640 MB more).
    #[test]
    #[ignore]
    fn real_downloads_install_speak_and_transcribe() {
        use crate::{sherpa, tts};
        let out = std::env::temp_dir().join("lj-e2e-real");
        let _ = std::fs::remove_dir_all(&out);
        std::fs::create_dir_all(&out).unwrap();
        let http = Http::new().unwrap();
        let fetch = |asset: &Pinned, name: &str| {
            let dest = out.join(name);
            let t = std::time::Instant::now();
            tauri::async_runtime::block_on(net::download_pinned(&http.client, asset, &dest, |_, _| {}))
                .unwrap_or_else(|e| panic!("{name}: {e}"));
            println!("downloaded + verified {name} ({} bytes) in {:?}", asset.size, t.elapsed());
            dest
        };
        let all = std::env::var("LJ_E2E_ALL_MODELS").is_ok();
        for name in ["base", "small"].into_iter().filter(|_| all) {
            let (_, asset) = model_asset(name).unwrap();
            let p = fetch(asset, &format!("ggml-{name}.bin"));
            assert!(model_installed(&p, asset));
            std::fs::remove_file(p).unwrap();
        }
        let zip = fetch(&WHISPER_ZIP, "whisper-bin.zip");
        let rt = fetch(&tts::RUNTIME, "runtime.tar.bz2");
        let md = fetch(&tts::MODEL, "model.tar.bz2");
        let (_, tiny) = model_asset("tiny").unwrap();
        let tiny_path = fetch(tiny, "ggml-tiny.bin");

        let bin = out.join("whisper").join("bin");
        install::install_archive(ArchiveKind::Zip, &zip, &bin, &WHISPER_BUNDLE).unwrap();
        assert!(WHISPER_BUNDLE.is_installed(&bin));
        WHISPER_BUNDLE.verify(&bin, install::is_code).unwrap();
        let tts_dir = out.join("tts");
        install::install_archive(ArchiveKind::TarBz2, &rt, &tts_dir.join("lib"), &tts::RUNTIME_BUNDLE).unwrap();
        install::install_archive(ArchiveKind::TarBz2, &md, &tts_dir.join("model"), &tts::MODEL_BUNDLE).unwrap();
        tts::RUNTIME_BUNDLE.verify(&tts_dir.join("lib"), |_| true).unwrap();
        tts::MODEL_BUNDLE.verify(&tts_dir.join("model"), |_| true).unwrap();

        let engine = sherpa::Engine::load(&tts_dir.join("lib"), &tts_dir.join("model")).unwrap();
        let audio = engine.generate("おはようございます。きょうはいいてんきですね。", "ja", 0, 1.0).unwrap();
        drop(engine);
        // whisper-cli wants 16 kHz mono: resample linearly.
        let ratio = audio.sample_rate as f64 / 16_000.0;
        let n = (audio.samples.len() as f64 / ratio) as usize;
        let samples = (0..n)
            .map(|i| {
                let x = i as f64 * ratio;
                let (j, f) = (x as usize, (x - x.floor()) as f32);
                let a = audio.samples[j];
                let b = *audio.samples.get(j + 1).unwrap_or(&a);
                a + (b - a) * f
            })
            .collect();
        let wav = out.join("speech16k.wav");
        std::fs::write(&wav, sherpa::wav_bytes(&sherpa::Audio { samples, sample_rate: 16_000 })).unwrap();
        let text = tauri::async_runtime::block_on(run_whisper(&bin, &tiny_path, &wav, "ja", TRANSCRIBE_TIMEOUT)).unwrap();
        println!("transcript: {text}");
        assert!(!text.is_empty());
        // The TTS DLLs must be deletable once the engine is dropped.
        std::fs::remove_dir_all(tts_dir.join("lib")).expect("voice engine DLLs still locked");
    }

    #[test]
    fn tail_keeps_the_end() {
        assert_eq!(tail("abcdef", 3), "def");
        assert_eq!(tail("ab", 3), "ab");
    }
}
