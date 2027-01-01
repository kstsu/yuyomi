//! Replaces a file so that a crash or a power cut leaves either the old file or the new one, never half of one.

use std::ffi::OsString;
use std::io;
use std::path::{Path, PathBuf};
use tokio::io::AsyncWriteExt;

/// `ja.json` -> `ja.json.tmp`
fn tmp_path(path: &Path) -> PathBuf {
    let mut s: OsString = path.as_os_str().to_owned();
    s.push(".tmp");
    PathBuf::from(s)
}

/// Writes `bytes` to a temporary file next to `path`, flushes it to disk and renames it over `path`. Creates the
/// folder if needed. Callers must not replace the same file twice at once.
pub async fn replace(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        tokio::fs::create_dir_all(dir).await?;
    }
    let tmp = tmp_path(path);
    let result = match write_flushed(&tmp, bytes).await {
        Ok(()) => tokio::fs::rename(&tmp, path).await,
        Err(e) => Err(e),
    };
    if result.is_err() {
        let _ = tokio::fs::remove_file(&tmp).await;
    }
    result
}

/// Without the flush, the rename could reach the disk before the content does.
async fn write_flushed(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let mut file = tokio::fs::File::create(path).await?;
    file.write_all(bytes).await?;
    file.sync_all().await
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::async_runtime::block_on;

    #[test]
    fn replaces_the_file_and_leaves_no_temporary_one() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("new folder").join("a.json");
        block_on(replace(&path, b"first")).unwrap();
        block_on(replace(&path, b"second")).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"second");
        assert!(!tmp_path(&path).exists());
    }

    #[test]
    fn a_write_that_was_cut_off_does_not_touch_the_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.json");
        block_on(replace(&path, b"{\"complete\":true}")).unwrap();
        std::fs::write(tmp_path(&path), b"{\"comp").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"{\"complete\":true}");
        block_on(replace(&path, b"{}")).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"{}");
    }

    #[test]
    fn a_failed_replace_keeps_the_old_content() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.json");
        block_on(replace(&path, b"old")).unwrap();
        std::fs::create_dir(tmp_path(&path)).unwrap();
        assert!(block_on(replace(&path, b"new")).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"old");
    }
}
