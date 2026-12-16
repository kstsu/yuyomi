//! The content of the learner's own decks (fronts, backs, readings, notes), one JSON file per language in
//! `<app data>/decks/<lang>.json`.
//!
//! It is kept out of the main progress file on purpose: that file is rewritten after every rating, and deck
//! content can be megabytes. This file is only read when a page needs the cards and only written when a deck
//! changes. Scheduling (FSRS state) and the deck list stay in the main progress file; see src/lib/deckStore.ts.
//!
//! The JSON travels as raw bytes (no JSON-in-JSON over IPC) and Rust keeps nothing in memory. Writes go to a
//! temporary file that then replaces the old one, so a crash never leaves half a file. The frontend validates
//! everything it reads; Rust only checks the language code (it becomes part of a file name) and the size.

use std::path::PathBuf;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager};
use tokio::sync::Mutex;

/// Well above the frontend's own limits (2 million characters of card text per language).
const MAX_BYTES: usize = 32 * 1024 * 1024;

/// Serializes writes and set-asides so two never interleave.
#[derive(Default)]
pub struct DeckFiles(Mutex<()>);

/// A language code becomes part of a path, so it must be two or three lowercase ASCII letters, nothing else.
pub fn valid_lang(lang: &str) -> bool {
    (2..=3).contains(&lang.len()) && lang.bytes().all(|b| b.is_ascii_lowercase())
}

fn decks_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map(|d| d.join("decks")).map_err(|e| format!("no app data folder: {e}"))
}

fn file_for(app: &AppHandle, lang: &str) -> Result<PathBuf, String> {
    if !valid_lang(lang) {
        return Err("unknown language".into());
    }
    Ok(decks_dir(app)?.join(format!("{lang}.json")))
}

/// The saved decks of a language as UTF-8 JSON bytes; empty when there are none yet.
#[tauri::command]
pub async fn decks_read(app: AppHandle, lang: String) -> Result<Response, String> {
    let path = file_for(&app, &lang)?;
    match tokio::fs::metadata(&path).await {
        Ok(meta) if meta.len() > MAX_BYTES as u64 => return Err("the decks file is too large".into()),
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Response::new(Vec::new())),
        Err(e) => return Err(format!("could not read your decks: {e}")),
    }
    match tokio::fs::read(&path).await {
        Ok(bytes) if bytes.len() > MAX_BYTES => Err("the decks file is too large".into()),
        Ok(bytes) => Ok(Response::new(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Response::new(Vec::new())),
        Err(e) => Err(format!("could not read your decks: {e}")),
    }
}

/// Replaces the saved decks of a language. Body: the JSON as raw bytes; header `x-lang`: the language.
#[tauri::command]
pub async fn decks_write(app: AppHandle, files: tauri::State<'_, DeckFiles>, request: Request<'_>) -> Result<(), String> {
    let lang = request.headers().get("x-lang").and_then(|v| v.to_str().ok()).unwrap_or("");
    let path = file_for(&app, lang)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the decks as raw bytes".into());
    };
    check_body(bytes)?;
    let _guard = files.0.lock().await;
    let dir = path.parent().ok_or("bad decks path")?;
    tokio::fs::create_dir_all(dir).await.map_err(|e| format!("could not create the decks folder: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    if let Err(e) = write_flushed(&tmp, bytes).await {
        let _ = tokio::fs::remove_file(&tmp).await;
        return Err(format!("could not save your decks: {e}"));
    }
    if let Err(e) = tokio::fs::rename(&tmp, &path).await {
        let _ = tokio::fs::remove_file(&tmp).await;
        return Err(format!("could not save your decks: {e}"));
    }
    Ok(())
}

/// Writes `bytes` and flushes them to disk, so the rename that follows never exposes an empty file after a crash.
async fn write_flushed(path: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    use tokio::io::AsyncWriteExt;
    let mut file = tokio::fs::File::create(path).await?;
    file.write_all(bytes).await?;
    file.sync_all().await
}

/// Moves an unreadable decks file aside (kept, renamed with the time) so the learner can start over.
#[tauri::command]
pub async fn decks_set_aside(app: AppHandle, files: tauri::State<'_, DeckFiles>, lang: String) -> Result<(), String> {
    let path = file_for(&app, &lang)?;
    let _guard = files.0.lock().await;
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let aside = path.with_file_name(format!("{lang}.unreadable-{stamp}.json"));
    match tokio::fs::rename(&path, &aside).await {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("could not move the old decks file: {e}")),
    }
}

/// The body must be a JSON object of a sane size (the frontend builds it; this is a last check).
pub fn check_body(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_BYTES {
        return Err("your decks are too large to save".into());
    }
    if bytes.first() != Some(&b'{') || std::str::from_utf8(bytes).is_err() {
        return Err("the decks data is not valid".into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plain_language_codes_become_file_names() {
        assert!(valid_lang("ja"));
        assert!(valid_lang("ko"));
        assert!(valid_lang("yue"));
        for bad in ["", "j", "JA", "ja/", "../x", "ja.json", "abcd", "j1", "ja\0"] {
            assert!(!valid_lang(bad), "{bad:?} must be refused");
        }
    }

    #[test]
    fn bodies_must_be_json_objects_within_the_limit() {
        assert!(check_body(b"{\"version\":1}").is_ok());
        assert!(check_body(b"[1]").is_err());
        assert!(check_body(b"").is_err());
        assert!(check_body(&[b'{', 0xFF]).is_err());
        let mut big = vec![b'{'];
        big.resize(MAX_BYTES + 1, b' ');
        assert!(check_body(&big).is_err());
    }
}
