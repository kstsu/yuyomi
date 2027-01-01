//! The learner's progress: `<app data>/progress.json`, and the last good copy in `progress.backup.json`.
//!
//! The JSON travels as raw bytes and the frontend validates it (src/lib/storage.ts). Saving goes through
//! [`safe_file::replace`], because a file written in place can be cut off by a crash and lose everything.

use crate::safe_file;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, State};
use tokio::sync::Mutex;

const FILE: &str = "progress.json";
const BACKUP_FILE: &str = "progress.backup.json";

/// A few MB at most in practice; anything near this is not ours.
const MAX_BYTES: usize = 64 * 1024 * 1024;

/// Keeps two writes from using the same temporary file at once.
#[derive(Default)]
pub struct ProgressFiles(Mutex<()>);

fn path_of(app: &AppHandle, backup: bool) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| format!("no app data folder: {e}"))?;
    Ok(dir.join(if backup { BACKUP_FILE } else { FILE }))
}

/// The file's bytes. A file that does not exist yet reads as `{}`; an empty one stays empty, which is damage.
async fn read_or_new(path: &Path) -> std::io::Result<Vec<u8>> {
    match tokio::fs::read(path).await {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(b"{}".to_vec()),
        other => other,
    }
}

fn check_body(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_BYTES {
        return Err("the progress is too large to save".into());
    }
    if bytes.first() != Some(&b'{') || std::str::from_utf8(bytes).is_err() {
        return Err("the progress data is not valid".into());
    }
    Ok(())
}

/// Copies an unreadable progress file to `progress.unreadable-<time>.json` and returns that name. The time is when
/// the file was last changed, so opening the app again with the same damaged file does not make another copy.
async fn copy_unreadable(path: &Path) -> std::io::Result<String> {
    let changed = tokio::fs::metadata(path).await?.modified()?;
    let stamp = changed.duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let name = format!("progress.unreadable-{stamp}.json");
    tokio::fs::copy(path, path.with_file_name(&name)).await?;
    Ok(name)
}

#[tauri::command]
pub async fn progress_read(app: AppHandle, backup: bool) -> Result<Response, String> {
    let path = path_of(&app, backup)?;
    read_or_new(&path).await.map(Response::new).map_err(|e| e.to_string())
}

/// Replaces the progress file, or the backup when the header `x-backup` is present. Body: the JSON as raw bytes.
#[tauri::command]
pub async fn progress_write(app: AppHandle, files: State<'_, ProgressFiles>, request: Request<'_>) -> Result<(), String> {
    let path = path_of(&app, request.headers().contains_key("x-backup"))?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the progress as raw bytes".into());
    };
    check_body(bytes)?;
    let _guard = files.0.lock().await;
    safe_file::replace(&path, bytes).await.map_err(|e| format!("could not save your progress: {e}"))
}

#[tauri::command]
pub async fn progress_copy_unreadable(app: AppHandle, files: State<'_, ProgressFiles>) -> Result<String, String> {
    let path = path_of(&app, false)?;
    let _guard = files.0.lock().await;
    copy_unreadable(&path).await.map_err(|e| format!("could not copy the unreadable progress file: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::async_runtime::block_on;

    #[test]
    fn a_missing_file_is_a_new_learner_but_an_empty_one_is_damage() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(FILE);
        assert_eq!(block_on(read_or_new(&path)).unwrap(), b"{}");
        std::fs::write(&path, b"").unwrap();
        assert_eq!(block_on(read_or_new(&path)).unwrap(), b"");
    }

    #[test]
    fn the_same_damaged_file_is_copied_once_and_left_in_place() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(FILE);
        std::fs::write(&path, b"{\"half").unwrap();
        let first = block_on(copy_unreadable(&path)).unwrap();
        let second = block_on(copy_unreadable(&path)).unwrap();
        assert_eq!(first, second);
        assert_eq!(std::fs::read(dir.path().join(first)).unwrap(), b"{\"half");
        assert_eq!(std::fs::read(&path).unwrap(), b"{\"half");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 2);
    }

    #[test]
    fn bodies_must_be_json_objects_within_the_limit() {
        assert!(check_body(b"{}").is_ok());
        for bad in [&b""[..], b"[1]", b"null", &[b'{', 0xFF]] {
            assert!(check_body(bad).is_err(), "{bad:?} must be refused");
        }
        let mut big = vec![b'{'];
        big.resize(MAX_BYTES + 1, b' ');
        assert!(check_body(&big).is_err());
    }
}
