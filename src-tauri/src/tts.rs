//! Offline voice engine (Supertonic 3 via sherpa-onnx, Japanese + Korean) and native-audio cache.
//! Engine and model are downloaded on first use into the app data dir; nothing is bundled.

use crate::sherpa::{self, Engine};
use crate::whisper::{download_with_event, http};
use base64::Engine as _;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

pub const RUNTIME_URL: &str = "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-win-x64-shared-MT-Release.tar.bz2";
pub const MODEL_URL: &str = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2";
const MODEL_ID: &str = "supertonic-3-int8";
const RUNTIME_FILES: &[&str] = &["sherpa-onnx-c-api.dll", "onnxruntime.dll", "onnxruntime_providers_shared.dll"];
const MODEL_FILES: &[&str] = &[
    "duration_predictor.int8.onnx", "text_encoder.int8.onnx", "vector_estimator.int8.onnx",
    "vocoder.int8.onnx", "tts.json", "unicode_indexer.bin", "voice.bin", "LICENSE",
];

#[derive(Default)]
pub struct TtsState(pub Mutex<Option<Engine>>);

#[derive(Serialize)]
pub struct TtsStatus {
    pub installed: bool,
    pub engine_bytes: u64,
    pub cache_bytes: u64,
    pub native_bytes: u64,
    pub dir: String,
}

fn data_dir(app: &AppHandle, sub: &str) -> Result<PathBuf, String> {
    let d = app.path().app_data_dir().map_err(|e| e.to_string())?.join(sub);
    std::fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}
fn tts_dir(app: &AppHandle) -> Result<PathBuf, String> { data_dir(app, "tts") }
fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> { data_dir(app, "tts-cache") }
fn native_dir(app: &AppHandle) -> Result<PathBuf, String> { data_dir(app, "native-audio") }

fn dir_size(p: &Path) -> u64 {
    std::fs::read_dir(p).map(|rd| rd.flatten().map(|e| {
        let m = e.metadata();
        match m { Ok(m) if m.is_dir() => dir_size(&e.path()), Ok(m) => m.len(), Err(_) => 0 }
    }).sum()).unwrap_or(0)
}

fn installed(dir: &Path) -> bool {
    RUNTIME_FILES[..2].iter().all(|f| dir.join("lib").join(f).exists())
        && MODEL_FILES[..7].iter().all(|f| dir.join("model").join(f).exists())
}

pub fn hash(parts: &[&str]) -> String {
    let mut h = Sha256::new();
    for p in parts { h.update(p.as_bytes()); h.update([0u8]); }
    h.finalize().iter().take(16).map(|b| format!("{b:02x}")).collect()
}

#[tauri::command]
pub fn tts_status(app: AppHandle) -> Result<TtsStatus, String> {
    let dir = tts_dir(&app)?;
    Ok(TtsStatus {
        installed: installed(&dir),
        engine_bytes: dir_size(&dir),
        cache_bytes: dir_size(&cache_dir(&app)?),
        native_bytes: dir_size(&native_dir(&app)?),
        dir: dir.to_string_lossy().to_string(),
    })
}

/// Extract selected files (matched by file name, flattened) from a .tar.bz2 archive.
fn extract_tar_bz2(archive: &Path, out: &Path, wanted: &[&str]) -> Result<usize, String> {
    std::fs::create_dir_all(out).map_err(|e| e.to_string())?;
    let f = std::fs::File::open(archive).map_err(|e| e.to_string())?;
    let mut tar = tar::Archive::new(bzip2::read::BzDecoder::new(std::io::BufReader::new(f)));
    let mut n = 0;
    for entry in tar.entries().map_err(|e| e.to_string())? {
        let mut entry = entry.map_err(|e| e.to_string())?;
        let path = entry.path().map_err(|e| e.to_string())?.into_owned();
        let Some(name) = path.file_name().and_then(|n| n.to_str()).map(|s| s.to_string()) else { continue };
        if !wanted.contains(&name.as_str()) { continue; }
        // The runtime ships DLLs in both bin/ and lib/; take the first copy of each.
        let dest = out.join(&name);
        if dest.exists() { continue; }
        let mut buf = Vec::new();
        entry.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        std::fs::write(&dest, buf).map_err(|e| e.to_string())?;
        n += 1;
    }
    Ok(n)
}

#[tauri::command]
pub async fn tts_setup(app: AppHandle) -> Result<(), String> {
    let dir = tts_dir(&app)?;
    let lib = dir.join("lib");
    if !RUNTIME_FILES[..2].iter().all(|f| lib.join(f).exists()) {
        let a = dir.join("runtime.tar.bz2");
        download_with_event(&app, RUNTIME_URL, &a, "engine", "tts-progress").await?;
        let (a2, l2) = (a.clone(), lib.clone());
        tauri::async_runtime::spawn_blocking(move || extract_tar_bz2(&a2, &l2, RUNTIME_FILES)).await.map_err(|e| e.to_string())??;
        let _ = std::fs::remove_file(&a);
    }
    let model = dir.join("model");
    if !MODEL_FILES[..7].iter().all(|f| model.join(f).exists()) {
        let a = dir.join("model.tar.bz2");
        download_with_event(&app, MODEL_URL, &a, "model", "tts-progress").await?;
        let (a2, m2) = (a.clone(), model.clone());
        tauri::async_runtime::spawn_blocking(move || extract_tar_bz2(&a2, &m2, MODEL_FILES)).await.map_err(|e| e.to_string())??;
        let _ = std::fs::remove_file(&a);
    }
    if !installed(&dir) {
        return Err("voice engine files missing after download".into());
    }
    Ok(())
}

#[tauri::command]
pub fn tts_delete(app: AppHandle, state: State<'_, TtsState>) -> Result<(), String> {
    *state.0.lock().map_err(|e| e.to_string())? = None; // unload before deleting DLLs
    let _ = std::fs::remove_dir_all(tts_dir(&app)?);
    let _ = std::fs::remove_dir_all(cache_dir(&app)?);
    Ok(())
}

#[tauri::command]
pub fn audio_clear_native(app: AppHandle) -> Result<(), String> {
    let _ = std::fs::remove_dir_all(native_dir(&app)?);
    Ok(())
}

/// Synthesize (or load from cache) speech; returns base64 WAV.
#[tauri::command]
pub async fn tts_speak(app: AppHandle, text: String, lang: String, voice: i32, speed: f32) -> Result<String, String> {
    if !matches!(lang.as_str(), "ja" | "ko") {
        return Err(format!("unsupported language '{lang}'"));
    }
    let text = text.trim().to_string();
    if text.is_empty() || text.chars().count() > 500 {
        return Err("text is empty or too long".into());
    }
    let speed = speed.clamp(0.5, 1.5);
    let voice = voice.clamp(0, 9);
    let key = hash(&[MODEL_ID, &lang, &voice.to_string(), &format!("{speed:.2}"), &text]);
    let file = cache_dir(&app)?.join(format!("{key}.wav"));
    if let Ok(bytes) = std::fs::read(&file) {
        return Ok(base64::engine::general_purpose::STANDARD.encode(bytes));
    }
    let dir = tts_dir(&app)?;
    if !installed(&dir) {
        return Err("Voice engine not installed".into());
    }
    let app2 = app.clone();
    let bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
        let state = app2.state::<TtsState>();
        let mut guard = state.0.lock().map_err(|e| e.to_string())?;
        if guard.is_none() {
            *guard = Some(Engine::load(&dir.join("lib"), &dir.join("model"))?);
        }
        let audio = guard.as_ref().unwrap().generate(&text, &lang, voice, speed)?;
        Ok(sherpa::wav_bytes(&audio))
    })
    .await
    .map_err(|e| e.to_string())??;
    let _ = std::fs::write(&file, &bytes);
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[derive(Serialize)]
pub struct NativeAudio { pub base64: String, pub mime: String }

fn allowed_audio_url(url: &str) -> bool {
    url.starts_with("https://upload.wikimedia.org/") || url.starts_with("https://tatoeba.org/audio/download/")
}

fn mime_for(url: &str) -> &'static str {
    let u = url.to_lowercase();
    let u = u.split('?').next().unwrap_or("").to_string();
    if u.ends_with(".wav") { "audio/wav" } else if u.ends_with(".ogg") || u.ends_with(".oga") { "audio/ogg" }
    else if u.ends_with(".flac") { "audio/flac" } else { "audio/mpeg" }
}

/// Fetch a native recording (Lingua Libre / Tatoeba), caching it on disk.
#[tauri::command]
pub async fn audio_fetch(app: AppHandle, url: String, cache_only: Option<bool>) -> Result<Option<NativeAudio>, String> {
    if !allowed_audio_url(&url) {
        return Err("audio URL not allowed".into());
    }
    let file = native_dir(&app)?.join(hash(&[&url]));
    let bytes = match std::fs::read(&file) {
        Ok(b) => b,
        Err(_) => {
            let r = http()?.get(&url).send().await.map_err(|e| e.to_string())?;
            if !r.status().is_success() {
                return Err(format!("HTTP {} for {url}", r.status()));
            }
            let b = r.bytes().await.map_err(|e| e.to_string())?.to_vec();
            std::fs::write(&file, &b).map_err(|e| e.to_string())?;
            b
        }
    };
    if cache_only.unwrap_or(false) {
        return Ok(None);
    }
    Ok(Some(NativeAudio { base64: base64::engine::general_purpose::STANDARD.encode(bytes), mime: mime_for(&url).into() }))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn hash_is_stable_and_distinguishes_parts() {
        assert_eq!(hash(&["a", "b"]), hash(&["a", "b"]));
        assert_ne!(hash(&["ab", ""]), hash(&["a", "b"]));
        assert_eq!(hash(&["x"]).len(), 32);
    }
    #[test]
    fn only_known_audio_hosts_are_allowed() {
        assert!(allowed_audio_url("https://upload.wikimedia.org/wikipedia/commons/a/ab/x.wav"));
        assert!(allowed_audio_url("https://tatoeba.org/audio/download/123"));
        assert!(!allowed_audio_url("https://evil.example/x.wav"));
        assert!(!allowed_audio_url("file:///C:/Windows/win.ini"));
    }
    #[test]
    fn wav_header_is_valid() {
        let w = sherpa::wav_bytes(&sherpa::Audio { samples: vec![0.0, 0.5, -0.5], sample_rate: 44100 });
        assert_eq!(&w[0..4], b"RIFF");
        assert_eq!(&w[8..12], b"WAVE");
        assert_eq!(w.len(), 44 + 6);
        assert_eq!(u32::from_le_bytes([w[24], w[25], w[26], w[27]]), 44100);
    }

    /// Real end-to-end check against downloaded archives:
    /// LJ_RUNTIME_TAR=... LJ_MODEL_TAR=... cargo test -- --ignored extract_and_speak
    #[test]
    #[ignore]
    fn extract_and_speak() {
        let rt = std::env::var("LJ_RUNTIME_TAR").unwrap();
        let md = std::env::var("LJ_MODEL_TAR").unwrap();
        let out = std::env::temp_dir().join("lj-tts-e2e");
        let _ = std::fs::remove_dir_all(&out);
        assert!(extract_tar_bz2(Path::new(&rt), &out.join("lib"), RUNTIME_FILES).unwrap() >= 2);
        assert_eq!(extract_tar_bz2(Path::new(&md), &out.join("model"), MODEL_FILES).unwrap(), MODEL_FILES.len());
        assert!(installed(&out));
        let e = Engine::load(&out.join("lib"), &out.join("model")).unwrap();
        for (lang, sid, text) in [("ja", 0, "おはようございます"), ("ko", 9, "감사합니다")] {
            let a = e.generate(text, lang, sid, 1.0).unwrap();
            assert!(a.samples.len() > a.sample_rate as usize / 2, "{lang} audio too short");
            std::fs::write(out.join(format!("{lang}.wav")), sherpa::wav_bytes(&a)).unwrap();
        }
    }
}
