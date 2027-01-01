//! Offline speech recognition using the prebuilt whisper.cpp program `whisper-cli`.
//! The program (see engines.rs) and the ggml model are downloaded on first use into the app data
//! directory (nothing large is bundled or committed). Both are pinned by SHA-256.

use crate::engines::{Engine, SPEECH, WHISPER_CLI};
use crate::install::{self, Busy};
use crate::net::{self, Http, Pinned};
use base64::Engine as _;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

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
    /// What the setup still has to download.
    pub missing_bytes: u64,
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

/// The whisper-cli to run: the downloaded one, or on a Mac the one inside the app.
fn whisper_cli(dir: &Path) -> Option<PathBuf> {
    let Some(engine) = SPEECH.first() else {
        let exe = std::env::current_exe().ok()?;
        // Next to the app. `cargo test` puts its own program some folders deeper.
        let folders = if cfg!(test) { 6 } else { 1 };
        return exe.ancestors().skip(1).take(folders).map(|d| d.join(WHISPER_CLI)).find(|p| p.is_file());
    };
    SPEECH.iter().all(|e| e.bundle.is_installed(&dir.join(e.dir))).then(|| dir.join(engine.dir).join(WHISPER_CLI))
}

/// The programs the setup still has to download.
fn missing_engines(dir: &Path) -> impl Iterator<Item = &'static Engine> + '_ {
    SPEECH.iter().filter(|e| !e.bundle.is_installed(&dir.join(e.dir)))
}

/// Re-check the programs and libraries we are about to run.
fn verify_engine(dir: &Path) -> Result<(), String> {
    SPEECH.iter().try_for_each(|e| e.bundle.verify(&dir.join(e.dir), install::is_code))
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
    let has_model = model_installed(&model_path(&dir, model), asset);
    let model_bytes = if has_model { 0 } else { asset.size };
    Ok(WhisperStatus {
        supported: ok,
        binary: ok && whisper_cli(&dir).is_some(),
        model: ok && has_model,
        missing_bytes: missing_engines(&dir).map(|e| e.asset.size).sum::<u64>() + model_bytes,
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
    for engine in missing_engines(&dir) {
        let archive = dir.join(format!("{}{}", engine.dir, install::ARCHIVE_SUFFIX));
        let result = async {
            net::download_pinned(&http.client, &engine.asset, &archive, emitter(&app, "engine")).await?;
            let (a2, target) = (archive.clone(), dir.join(engine.dir));
            tauri::async_runtime::spawn_blocking(move || install::install_archive(engine.kind, &a2, &target, &engine.bundle))
                .await
                .map_err(|e| e.to_string())?
        }
        .await;
        let _ = tokio::fs::remove_file(&archive).await;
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
async fn run_whisper(dir: &Path, model: &Path, wav: &Path, language: &str, limit: Duration) -> Result<String, String> {
    let cli = whisper_cli(dir).ok_or("Speech engine not installed yet")?;
    let mut cmd = tokio::process::Command::new(&cli);
    cmd.arg("-m").arg(model)
        .arg("-f").arg(wav)
        .arg("-l").arg(language)
        .args(["-nt", "-np", "-t", "4"])
        .current_dir(cli.parent().unwrap_or(dir))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    {
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
        // whisper-cli finds the Visual C++ runtime here if Windows has none.
        let path = std::env::var_os("PATH").unwrap_or_default();
        let dirs = SPEECH.iter().map(|e| dir.join(e.dir)).chain(std::env::split_paths(&path));
        cmd.env("PATH", std::env::join_paths(dirs).map_err(|e| e.to_string())?);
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
    let mp = model_path(&dir, model);
    if whisper_cli(&dir).is_none() || !model_installed(&mp, asset) {
        return Err("Speech engine not installed yet".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(wav_base64.as_bytes()).map_err(|e| e.to_string())?;
    drop(wav_base64);
    if bytes.len() > MAX_AUDIO_BYTES {
        return Err("the recording is too long".into());
    }
    let tmp_dir = dir.join("tmp");
    let (dir2, tmp_dir2) = (dir.clone(), tmp_dir.clone());
    let wav = tauri::async_runtime::spawn_blocking(move || -> Result<TempFile, String> {
        verify_engine(&dir2)?;
        let wav = TempFile::new(&tmp_dir2, "wav").map_err(|e| e.to_string())?;
        std::fs::write(&wav.0, &bytes).map_err(|e| e.to_string())?;
        Ok(wav)
    })
    .await
    .map_err(|e| e.to_string())??;
    let result = run_whisper(&dir, &mp, &wav.0, &language, TRANSCRIBE_TIMEOUT).await;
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
        use crate::{engines::VOICE, install::ArchiveKind, sherpa, tts};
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
        let rt = fetch(&VOICE.asset, "runtime.tar.bz2");
        let md = fetch(&tts::MODEL, "model.tar.bz2");
        let (_, tiny) = model_asset("tiny").unwrap();
        let tiny_path = fetch(tiny, "ggml-tiny.bin");

        let whisper = out.join("whisper");
        for e in SPEECH {
            let archive = fetch(&e.asset, &format!("{}{}", e.dir, install::ARCHIVE_SUFFIX));
            install::install_archive(e.kind, &archive, &whisper.join(e.dir), &e.bundle).unwrap();
        }
        verify_engine(&whisper).unwrap();
        let tts_dir = out.join("tts");
        install::install_archive(VOICE.kind, &rt, &tts_dir.join("lib"), &VOICE.bundle).unwrap();
        install::install_archive(ArchiveKind::TarBz2, &md, &tts_dir.join("model"), &tts::MODEL_BUNDLE).unwrap();
        VOICE.bundle.verify(&tts_dir.join("lib"), |_| true).unwrap();
        tts::MODEL_BUNDLE.verify(&tts_dir.join("model"), |_| true).unwrap();

        let engine = tts::load_engine(&tts_dir.join("lib"), &tts_dir.join("model")).unwrap();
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
        let text = tauri::async_runtime::block_on(run_whisper(&whisper, &tiny_path, &wav, "ja", TRANSCRIBE_TIMEOUT)).unwrap();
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
