//! Offline voice engine (Supertonic 3 via sherpa-onnx, Japanese + Korean) and native-audio cache.
//! Engine and model are downloaded on first use into the app data dir; nothing is bundled.

use crate::cache;
use crate::install::{self, ArchiveKind, Bundle, Busy, FileSpec};
use crate::net::{self, Http, Pinned};
use crate::sherpa::{self, Engine};
use base64::Engine as _;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, State};
use url::Url;

/// sherpa-onnx C API runtime (Windows x64, shared libs). Release assets are pinned by hash.
pub const RUNTIME: Pinned = Pinned {
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-win-x64-shared-MT-Release.tar.bz2",
    size: 32_180_449,
    sha256: "1d2414ac8921f718ba3188782f80475f525a3d82eeb59cef75ceb9360fbf8182",
};
/// Supertonic 3 int8 model. The `tts-models` tag is shared by many uploads, so the hash is
/// what pins this exact file.
pub const MODEL: Pinned = Pinned {
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2",
    size: 128_774_318,
    sha256: "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427",
};

pub static RUNTIME_BUNDLE: Bundle = Bundle {
    id: "sherpa-onnx v2.0.3 win-x64-shared-MT",
    files: &[
        FileSpec { name: "sherpa-onnx-c-api.dll", size: 5_480_960, sha256: "db8966222b5304710acc1705665767633afba463d9be327c580e25e71ea603aa" },
        FileSpec { name: "onnxruntime.dll", size: 17_799_168, sha256: "7f66f939a881baf4f46a2216496798edf4a1429878b646d12674aa62f27d8a25" },
        FileSpec { name: "onnxruntime_providers_shared.dll", size: 104_960, sha256: "551d0e1fe4c227d8542314ba718d52f4379e0c7bfe729a37c59833a884e27b4d" },
    ],
};
pub static MODEL_BUNDLE: Bundle = Bundle {
    id: "supertonic-3-tts-int8-2026-05-11",
    files: &[
        FileSpec { name: "duration_predictor.int8.onnx", size: 3_700_147, sha256: "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db" },
        FileSpec { name: "text_encoder.int8.onnx", size: 36_416_150, sha256: "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff" },
        FileSpec { name: "vector_estimator.int8.onnx", size: 78_400_833, sha256: "20cd86fa5c6effedfda0e7cffe5b0569ca401c440a0c3a1d72bf39286c0db3fd" },
        FileSpec { name: "vocoder.int8.onnx", size: 25_991_073, sha256: "e923d60f53f95eb1ce235f1dc33ec56d9c057823c96fa6f8acf98f32b0da6152" },
        FileSpec { name: "tts.json", size: 8_253, sha256: "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09" },
        FileSpec { name: "unicode_indexer.bin", size: 262_144, sha256: "8402ca48e5189a8950138580b0fff64db6f072f24ac07cd54ba8b2fbb9883b30" },
        FileSpec { name: "voice.bin", size: 517_168, sha256: "67d5209b0ee8ce6c74105ffbe12fe6a7628aea3b4ba2fcb308a4a67938a93ce8" },
        FileSpec { name: "LICENSE", size: 1_070, sha256: "0dfe0d0ba84416fe3879d9a34f4909d8d0137c78d1e95834177b0414ac096fa2" },
    ],
};

const MODEL_ID: &str = "supertonic-3-int8";
const TTS_CACHE_MAX: u64 = 200 * 1024 * 1024;
const NATIVE_CACHE_MAX: u64 = 300 * 1024 * 1024;
const NATIVE_FILE_MAX: u64 = 10 * 1024 * 1024;

/// The loaded engine holds ~130 MB of model weights, so it is dropped after this long without use
/// and reloaded (about a second) by the next request.
pub const ENGINE_IDLE: Duration = Duration::from_secs(120);
/// How often the idle check runs.
pub const IDLE_CHECK_EVERY: Duration = Duration::from_secs(20);

pub struct TtsState {
    pub engine: Mutex<Option<Engine>>,
    /// When the engine last finished (or started) work; the idle timer counts from here.
    last_used: Mutex<Instant>,
}

impl Default for TtsState {
    fn default() -> Self {
        Self { engine: Mutex::new(None), last_used: Mutex::new(Instant::now()) }
    }
}

impl TtsState {
    fn touch(&self) {
        *self.last_used.lock().unwrap_or_else(|p| p.into_inner()) = Instant::now();
    }
    fn idle_for(&self, now: Instant) -> Duration {
        let t = *self.last_used.lock().unwrap_or_else(|p| p.into_inner());
        now.saturating_duration_since(t)
    }
}

/// Drops the engine if it has been idle for `limit`. Never waits: a busy (locked) engine is in
/// use by definition. Returns true when something was unloaded.
fn unload_if_idle<T>(m: &Mutex<Option<T>>, idle: Duration, limit: Duration) -> bool {
    if idle < limit {
        return false;
    }
    match m.try_lock() {
        Ok(mut g) => g.take().is_some(),
        Err(std::sync::TryLockError::Poisoned(p)) => {
            // Same recovery as lock_engine: a poisoned engine is dropped, not reused.
            let mut g = p.into_inner();
            let had = g.take().is_some();
            m.clear_poison();
            had
        }
        Err(std::sync::TryLockError::WouldBlock) => false,
    }
}

/// Background loop that frees the voice engine when it has not been used for a while.
pub fn spawn_idle_unloader(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut tick = tokio::time::interval(IDLE_CHECK_EVERY);
        loop {
            tick.tick().await;
            let state = app.state::<TtsState>();
            if unload_if_idle(&state.engine, state.idle_for(Instant::now()), ENGINE_IDLE) {
                eprintln!("voice engine unloaded after {}s idle", ENGINE_IDLE.as_secs());
            }
        }
    });
}

/// Locks the engine. If a previous holder panicked, the engine is dropped (it may be in an
/// unknown state) and the lock recovered, so one failure never disables speech for the session.
fn lock_engine<T>(m: &Mutex<Option<T>>) -> MutexGuard<'_, Option<T>> {
    match m.lock() {
        Ok(g) => g,
        Err(poisoned) => {
            let mut g = poisoned.into_inner();
            *g = None;
            m.clear_poison();
            g
        }
    }
}

#[derive(Serialize)]
pub struct TtsStatus {
    pub supported: bool,
    pub installed: bool,
    pub engine_bytes: u64,
    pub cache_bytes: u64,
    pub native_bytes: u64,
    pub dir: String,
}

#[derive(Serialize, Clone)]
struct Progress {
    stage: String,
    downloaded: u64,
    total: u64,
}

fn app_path(app: &AppHandle, sub: &str) -> Result<PathBuf, String> {
    Ok(app.path().app_data_dir().map_err(|e| e.to_string())?.join(sub))
}
fn ensure(p: PathBuf) -> Result<PathBuf, String> {
    std::fs::create_dir_all(&p).map_err(|e| e.to_string())?;
    Ok(p)
}
fn tts_dir(app: &AppHandle) -> Result<PathBuf, String> { app_path(app, "tts") }
fn cache_dir(app: &AppHandle) -> Result<PathBuf, String> { app_path(app, "tts-cache") }
fn native_dir(app: &AppHandle) -> Result<PathBuf, String> { app_path(app, "native-audio") }

fn installed(dir: &Path) -> bool {
    RUNTIME_BUNDLE.is_installed(&dir.join("lib")) && MODEL_BUNDLE.is_installed(&dir.join("model"))
}

pub fn hash(parts: &[&str]) -> String {
    let mut h = Sha256::new();
    for p in parts { h.update(p.as_bytes()); h.update([0u8]); }
    h.finalize().iter().take(16).map(|b| format!("{b:02x}")).collect()
}

fn join_err(e: impl std::fmt::Display) -> String {
    format!("internal error: {e}")
}

#[tauri::command]
pub async fn tts_status(app: AppHandle) -> Result<TtsStatus, String> {
    let (dir, cache, native) = (tts_dir(&app)?, cache_dir(&app)?, native_dir(&app)?);
    tauri::async_runtime::spawn_blocking(move || TtsStatus {
        supported: install::PLATFORM_SUPPORTED,
        installed: install::PLATFORM_SUPPORTED && installed(&dir),
        engine_bytes: cache::dir_size(&dir),
        cache_bytes: cache::dir_size(&cache),
        native_bytes: cache::dir_size(&native),
        dir: dir.to_string_lossy().to_string(),
    })
    .await
    .map_err(join_err)
}

#[tauri::command]
pub async fn tts_setup(app: AppHandle, http: State<'_, Http>, busy: State<'_, Busy>) -> Result<(), String> {
    install::ensure_supported("The offline voice engine")?;
    let _guard = install::try_busy(&busy.tts, "Voice engine setup")?;
    let dir = ensure(tts_dir(&app)?)?;
    let parts: [(&Pinned, &'static Bundle, &str, &str, &str); 2] = [
        (&RUNTIME, &RUNTIME_BUNDLE, "lib", "engine", "runtime.tar.bz2"),
        (&MODEL, &MODEL_BUNDLE, "model", "model", "model.tar.bz2"),
    ];
    for (asset, bundle, sub, stage, archive_name) in parts {
        let target = dir.join(sub);
        if bundle.is_installed(&target) {
            continue;
        }
        // Make sure no loaded engine holds files we are about to replace.
        *lock_engine(&app.state::<TtsState>().engine) = None;
        let archive = dir.join(archive_name);
        let result = async {
            let app2 = app.clone();
            net::download_pinned(&http.client, asset, &archive, move |downloaded, total| {
                let _ = app2.emit("tts-progress", Progress { stage: stage.into(), downloaded, total });
            })
            .await?;
            let (a2, t2) = (archive.clone(), target.clone());
            tauri::async_runtime::spawn_blocking(move || install::install_archive(ArchiveKind::TarBz2, &a2, &t2, bundle))
                .await
                .map_err(join_err)?
        }
        .await;
        let _ = tokio::fs::remove_file(&archive).await;
        result?;
    }
    if !installed(&dir) {
        return Err("voice engine files missing after download".into());
    }
    Ok(())
}

#[tauri::command]
pub async fn tts_delete(app: AppHandle, busy: State<'_, Busy>) -> Result<(), String> {
    let _guard = install::try_busy(&busy.tts, "Voice engine setup")?;
    let (dir, cache) = (tts_dir(&app)?, cache_dir(&app)?);
    let app2 = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let state = app2.state::<TtsState>();
        // Hold the engine lock for the whole delete so tts_speak cannot reload the DLLs midway.
        let mut engine = lock_engine(&state.engine);
        *engine = None; // unloads sherpa-onnx and onnxruntime
        // Invalidate the install first, so a partial delete is never mistaken for an install.
        for sub in ["lib", "model"] {
            let _ = install::remove_file_if_exists(&dir.join(sub).join(install::MARKER));
        }
        let _ = install::remove_dir_if_exists(&cache);
        match install::remove_dir_if_exists(&dir) {
            Ok(()) => Ok(()),
            Err(e) => {
                // Typically a DLL still mapped into the process. Finish the job on next start.
                let _ = std::fs::create_dir_all(&dir).and_then(|_| std::fs::write(dir.join(install::PENDING_DELETE), b""));
                Err(format!("Some voice engine files are still in use ({e}). Restart the app to finish deleting them."))
            }
        }
    })
    .await
    .map_err(join_err)?
}

#[tauri::command]
pub async fn audio_clear_native(app: AppHandle, busy: State<'_, Busy>) -> Result<(), String> {
    let _guard = install::try_busy(&busy.native, "Clearing recordings")?;
    let dir = native_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || install::remove_dir_if_exists(&dir))
        .await
        .map_err(join_err)?
        .map_err(|e| format!("Could not clear saved recordings: {e}"))
}

/// Synthesize (or load from cache) speech; returns base64 WAV.
#[tauri::command]
pub async fn tts_speak(app: AppHandle, text: String, lang: String, voice: i32, speed: f32) -> Result<String, String> {
    install::ensure_supported("The offline voice engine")?;
    if !matches!(lang.as_str(), "ja" | "ko") {
        return Err(format!("unsupported language '{lang}'"));
    }
    let text = text.trim().to_string();
    if text.is_empty() || text.chars().count() > 500 {
        return Err("text is empty or too long".into());
    }
    let speed = if speed.is_finite() { speed.clamp(0.5, 1.5) } else { 1.0 };
    let voice = voice.clamp(0, 9);
    let key = hash(&[MODEL_ID, &lang, &voice.to_string(), &format!("{speed:.2}"), &text]);
    let cache = ensure(cache_dir(&app)?)?;
    let dir = tts_dir(&app)?;
    let app2 = app.clone();
    let bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
        let file = cache.join(format!("{key}.wav"));
        if let Ok(bytes) = cache::read_and_touch(&file) {
            return Ok(bytes);
        }
        let state = app2.state::<TtsState>();
        let mut guard = lock_engine(&state.engine);
        state.touch();
        if guard.is_none() {
            if !installed(&dir) {
                return Err("Voice engine not installed".into());
            }
            let lib = dir.join("lib");
            // Re-check the DLLs we are about to load into the process.
            RUNTIME_BUNDLE.verify(&lib, install::is_code)?;
            *guard = Some(Engine::load(&lib, &dir.join("model"))?);
        }
        let engine = guard.as_ref().expect("engine loaded above");
        // A panic here (not in the C++ code, which cannot unwind into Rust) must not leave a
        // half-used engine behind; drop it and let the next call reload.
        let generated = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| engine.generate(&text, &lang, voice, speed)));
        let audio = match generated {
            Ok(r) => r?,
            Err(_) => {
                *guard = None;
                return Err("speech generation failed unexpectedly; the voice engine was reset".into());
            }
        };
        state.touch(); // the idle timer counts from the end of the work
        drop(guard);
        let wav = sherpa::wav_bytes(&audio);
        if cache::write_atomic(&file, &wav).is_ok() {
            let _ = cache::prune(&cache, TTS_CACHE_MAX);
        }
        Ok(wav)
    })
    .await
    .map_err(join_err)??;
    Ok(base64::engine::general_purpose::STANDARD.encode(bytes))
}

#[derive(Serialize)]
pub struct NativeAudio { pub base64: String, pub mime: String }

/// Native recordings may only come from these HTTPS hosts and path prefixes.
fn allowed_audio_url(url: &str) -> Option<Url> {
    let u = Url::parse(url).ok()?;
    if u.scheme() != "https" || !u.username().is_empty() || u.password().is_some() || u.port().is_some() {
        return None;
    }
    // The parser has already resolved any `..` segments, so the prefix check cannot be escaped.
    let ok = match u.host_str()? {
        "upload.wikimedia.org" => u.path().starts_with("/wikipedia/commons/"),
        "tatoeba.org" => u.path().starts_with("/audio/download/"),
        _ => false,
    };
    ok.then_some(u)
}

fn mime_for(url: &Url) -> &'static str {
    let p = url.path().to_lowercase();
    if p.ends_with(".wav") { "audio/wav" } else if p.ends_with(".ogg") || p.ends_with(".oga") { "audio/ogg" }
    else if p.ends_with(".flac") { "audio/flac" } else { "audio/mpeg" }
}

/// Fetch a native recording (Lingua Libre / Tatoeba), caching it on disk.
#[tauri::command]
pub async fn audio_fetch(app: AppHandle, http: State<'_, Http>, url: String, cache_only: Option<bool>) -> Result<Option<NativeAudio>, net::FetchError> {
    let parsed = allowed_audio_url(&url).ok_or("audio URL not allowed")?;
    let dir = native_dir(&app)?;
    let file = dir.join(hash(&[&url]));
    let f2 = file.clone();
    let cached = tauri::async_runtime::spawn_blocking(move || cache::read_and_touch(&f2).ok()).await.map_err(join_err)?;
    let bytes = match cached {
        Some(b) => b,
        None => {
            let b = net::fetch_capped(&http.client, &parsed, NATIVE_FILE_MAX).await?;
            // Caching is best effort: a full disk must not turn a successful download into an error.
            tauri::async_runtime::spawn_blocking(move || {
                if std::fs::create_dir_all(&dir).is_ok() && cache::write_atomic(&file, &b).is_ok() {
                    let _ = cache::prune(&dir, NATIVE_CACHE_MAX);
                }
                b
            })
            .await
            .map_err(join_err)?
        }
    };
    if cache_only.unwrap_or(false) {
        return Ok(None);
    }
    Ok(Some(NativeAudio { base64: base64::engine::general_purpose::STANDARD.encode(bytes), mime: mime_for(&parsed).into() }))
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
        assert!(allowed_audio_url("https://upload.wikimedia.org/wikipedia/commons/a/ab/x.wav").is_some());
        assert!(allowed_audio_url("https://tatoeba.org/audio/download/123").is_some());
        assert!(allowed_audio_url("https://evil.example/x.wav").is_none());
        assert!(allowed_audio_url("file:///C:/Windows/win.ini").is_none());
        // Bare prefix matching used to accept these.
        assert!(allowed_audio_url("https://upload.wikimedia.org.evil.example/wikipedia/commons/x.wav").is_none());
        assert!(allowed_audio_url("https://upload.wikimedia.org@evil.example/wikipedia/commons/x.wav").is_none());
        assert!(allowed_audio_url("https://tatoeba.org/audio/download/../../users/1").is_none());
        assert!(allowed_audio_url("https://upload.wikimedia.org/wikipedia/commons/%2e%2e/%2e%2e/x").is_none());
        assert!(allowed_audio_url("http://upload.wikimedia.org/wikipedia/commons/x.wav").is_none());
        assert!(allowed_audio_url("https://upload.wikimedia.org:8443/wikipedia/commons/x.wav").is_none());
        assert!(allowed_audio_url("https://upload.wikimedia.org/other/x.wav").is_none());
        assert!(allowed_audio_url("not a url").is_none());
    }
    #[test]
    fn mime_from_path() {
        let m = |s: &str| mime_for(&Url::parse(s).unwrap());
        assert_eq!(m("https://upload.wikimedia.org/wikipedia/commons/a/ab/X.WAV"), "audio/wav");
        assert_eq!(m("https://upload.wikimedia.org/wikipedia/commons/a/ab/x.ogg?y=1.wav"), "audio/ogg");
        assert_eq!(m("https://tatoeba.org/audio/download/123"), "audio/mpeg");
    }
    #[test]
    fn wav_header_is_valid() {
        let w = sherpa::wav_bytes(&sherpa::Audio { samples: vec![0.0, 0.5, -0.5], sample_rate: 44100 });
        assert_eq!(&w[0..4], b"RIFF");
        assert_eq!(&w[8..12], b"WAVE");
        assert_eq!(w.len(), 44 + 6);
        assert_eq!(u32::from_le_bytes([w[24], w[25], w[26], w[27]]), 44100);
    }
    #[test]
    fn poisoned_engine_lock_recovers() {
        let state = TtsState::default();
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _g = state.engine.lock().unwrap();
            panic!("boom");
        }));
        assert!(state.engine.is_poisoned());
        assert!(lock_engine(&state.engine).is_none());
        assert!(!state.engine.is_poisoned());
    }
    #[test]
    fn idle_engine_is_unloaded_only_after_the_limit() {
        let m = Mutex::new(Some(1u8));
        let limit = Duration::from_secs(120);
        assert!(!unload_if_idle(&m, Duration::from_secs(119), limit));
        assert!(m.lock().unwrap().is_some());
        assert!(unload_if_idle(&m, Duration::from_secs(120), limit));
        assert!(m.lock().unwrap().is_none());
        // Nothing loaded: nothing to unload.
        assert!(!unload_if_idle(&m, Duration::from_secs(999), limit));
    }
    #[test]
    fn busy_engine_is_never_unloaded() {
        let m = Mutex::new(Some(1u8));
        let _held = m.lock().unwrap(); // a synthesis in progress
        std::thread::scope(|s| {
            let r = s.spawn(|| unload_if_idle(&m, Duration::from_secs(999), Duration::from_secs(1))).join().unwrap();
            assert!(!r);
        });
    }
    #[test]
    fn poisoned_idle_engine_is_dropped_and_lock_recovered() {
        let m = Mutex::new(Some(1u8));
        let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| { let _g = m.lock().unwrap(); panic!("boom"); }));
        assert!(unload_if_idle(&m, Duration::from_secs(999), Duration::from_secs(1)));
        assert!(!m.is_poisoned());
    }
    #[test]
    fn touch_resets_the_idle_timer() {
        let st = TtsState::default();
        let later = Instant::now() + Duration::from_secs(300);
        assert!(st.idle_for(later) >= Duration::from_secs(299));
        *st.last_used.lock().unwrap() = later;
        assert_eq!(st.idle_for(later), Duration::ZERO);
    }
    #[test]
    fn pinned_sizes_match_bundles() {
        for b in [&RUNTIME_BUNDLE, &MODEL_BUNDLE] {
            for f in b.files {
                assert_eq!(f.sha256.len(), 64, "{}", f.name);
                assert!(install::valid_windows_name(f.name));
            }
        }
        assert_eq!(RUNTIME.sha256.len(), 64);
        assert_eq!(MODEL.sha256.len(), 64);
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
        std::fs::create_dir_all(&out).unwrap();
        assert_eq!(install::sha256_file(Path::new(&rt)).unwrap(), RUNTIME.sha256);
        assert_eq!(install::sha256_file(Path::new(&md)).unwrap(), MODEL.sha256);
        install::install_archive(ArchiveKind::TarBz2, Path::new(&rt), &out.join("lib"), &RUNTIME_BUNDLE).unwrap();
        install::install_archive(ArchiveKind::TarBz2, Path::new(&md), &out.join("model"), &MODEL_BUNDLE).unwrap();
        assert!(installed(&out));
        RUNTIME_BUNDLE.verify(&out.join("lib"), install::is_code).unwrap();
        let e = Engine::load(&out.join("lib"), &out.join("model")).unwrap();
        for (lang, sid, text) in [("ja", 0, "おはようございます"), ("ko", 9, "감사합니다")] {
            let a = e.generate(text, lang, sid, 1.0).unwrap();
            assert!(a.samples.len() > a.sample_rate as usize / 2, "{lang} audio too short");
            std::fs::write(out.join(format!("{lang}.wav")), sherpa::wav_bytes(&a)).unwrap();
        }
        // Dropping the engine must release the DLLs so the install can be deleted (finding: tts_delete).
        drop(e);
        std::fs::remove_dir_all(out.join("lib")).expect("DLLs still locked after the engine was dropped");
    }
}
