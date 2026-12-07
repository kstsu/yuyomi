//! Offline speech recognition using the prebuilt whisper.cpp `whisper-cli.exe`.
//! The binary and the ggml model are downloaded on first use into the app data
//! directory (nothing large is bundled or committed).

use base64::Engine;
use futures_util::StreamExt;
use serde::Serialize;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter, Manager};

const WHISPER_ZIP_URL: &str =
    "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip";
const MODEL_URL_BASE: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/";

#[derive(Serialize)]
pub struct WhisperStatus {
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
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("whisper");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn sanitize_model(name: &str) -> Result<String, String> {
    match name {
        "base" | "small" | "tiny" => Ok(name.to_string()),
        _ => Err(format!("unsupported model '{name}'")),
    }
}

fn model_path(dir: &Path, model: &str) -> PathBuf {
    dir.join(format!("ggml-{model}.bin"))
}

fn cli_path(dir: &Path) -> PathBuf {
    dir.join("bin").join("whisper-cli.exe")
}

#[tauri::command]
pub fn whisper_status(app: AppHandle, model: String) -> Result<WhisperStatus, String> {
    let model = sanitize_model(&model)?;
    let dir = whisper_dir(&app)?;
    Ok(WhisperStatus {
        binary: cli_path(&dir).exists(),
        model: model_path(&dir, &model).exists(),
        model_name: model,
        dir: dir.to_string_lossy().to_string(),
    })
}

pub(crate) fn http() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent("learn-languages-desktop/0.1 (open-source study app)")
        .build()
        .map_err(|e| e.to_string())
}

async fn download(app: &AppHandle, url: &str, dest: &Path, stage: &str) -> Result<(), String> {
    download_with_event(app, url, dest, stage, "whisper-progress").await
}

/// Streams `url` to `dest` (via a .part file), emitting progress events named `event`.
pub(crate) async fn download_with_event(app: &AppHandle, url: &str, dest: &Path, stage: &str, event: &str) -> Result<(), String> {
    let tmp = dest.with_extension("part");
    let resp = http()?.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("download failed: HTTP {} for {url}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(0);
    let mut file = std::fs::File::create(&tmp).map_err(|e| e.to_string())?;
    let mut stream = resp.bytes_stream();
    let mut downloaded: u64 = 0;
    let mut last_emit: u64 = 0;
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(|e| e.to_string())?;
        file.write_all(&chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        if downloaded - last_emit > 512 * 1024 || downloaded == total {
            last_emit = downloaded;
            let _ = app.emit(
                event,
                Progress { stage: stage.into(), downloaded, total },
            );
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    std::fs::rename(&tmp, dest).map_err(|e| e.to_string())?;
    Ok(())
}

fn extract_zip(zip_path: &Path, out_dir: &Path) -> Result<(), String> {
    let f = std::fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(f).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(out_dir).map_err(|e| e.to_string())?;
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        // Flatten: we only need the files (exe + dlls), never trust archive paths.
        let name = match entry.enclosed_name().and_then(|p| p.file_name().map(|n| n.to_owned())) {
            Some(n) => n,
            None => continue,
        };
        let lower = name.to_string_lossy().to_lowercase();
        if !(lower.ends_with(".dll") || lower == "whisper-cli.exe") {
            continue;
        }
        let mut out = std::fs::File::create(out_dir.join(&name)).map_err(|e| e.to_string())?;
        std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Downloads whisper-cli and the model if missing, emitting `whisper-progress` events.
#[tauri::command]
pub async fn whisper_setup(app: AppHandle, model: String) -> Result<(), String> {
    let model = sanitize_model(&model)?;
    let dir = whisper_dir(&app)?;
    if !cli_path(&dir).exists() {
        let zip_path = dir.join("whisper-bin.zip");
        download(&app, WHISPER_ZIP_URL, &zip_path, "engine").await?;
        extract_zip(&zip_path, &dir.join("bin"))?;
        let _ = std::fs::remove_file(&zip_path);
        if !cli_path(&dir).exists() {
            return Err("whisper-cli.exe not found in downloaded archive".into());
        }
    }
    let mp = model_path(&dir, &model);
    if !mp.exists() {
        let url = format!("{MODEL_URL_BASE}ggml-{model}.bin");
        download(&app, &url, &mp, "model").await?;
    }
    Ok(())
}

/// Transcribes a base64-encoded 16 kHz mono WAV in the given language ("ja", "ko").
#[tauri::command]
pub async fn transcribe(
    app: AppHandle,
    wav_base64: String,
    model: String,
    language: String,
) -> Result<String, String> {
    let model = sanitize_model(&model)?;
    if !matches!(language.as_str(), "ja" | "ko") {
        return Err(format!("unsupported language '{language}'"));
    }
    let dir = whisper_dir(&app)?;
    let cli = cli_path(&dir);
    let mp = model_path(&dir, &model);
    if !cli.exists() || !mp.exists() {
        return Err("Speech engine not installed yet".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(wav_base64.as_bytes())
        .map_err(|e| e.to_string())?;
    let wav = dir.join("recording.wav");
    std::fs::write(&wav, bytes).map_err(|e| e.to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new(&cli);
        cmd.arg("-m").arg(&mp)
            .arg("-f").arg(&wav)
            .arg("-l").arg(&language)
            .args(["-nt", "-np", "-t", "4"])
            .current_dir(cli.parent().unwrap_or(Path::new(".")));
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        let out = cmd.output().map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
