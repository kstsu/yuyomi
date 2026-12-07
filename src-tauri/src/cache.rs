//! Small on-disk caches (synthesized speech, native recordings): atomic writes and a
//! size cap that evicts the least recently used files (by modification time; hits touch it).

use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::SystemTime;

static COUNTER: AtomicU64 = AtomicU64::new(0);

fn unique_tmp(path: &Path) -> PathBuf {
    let n = COUNTER.fetch_add(1, Ordering::Relaxed);
    let mut s = path.as_os_str().to_owned();
    s.push(format!(".{}-{n}.part", std::process::id()));
    PathBuf::from(s)
}

/// Writes `data` to a unique temp file next to `path`, then renames it over `path`, so readers
/// never see a partial file.
pub fn write_atomic(path: &Path, data: &[u8]) -> io::Result<()> {
    let tmp = unique_tmp(path);
    let r = std::fs::write(&tmp, data).and_then(|_| std::fs::rename(&tmp, path));
    if r.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    r
}

/// Reads a cached file and marks it as recently used.
pub fn read_and_touch(path: &Path) -> io::Result<Vec<u8>> {
    let data = std::fs::read(path)?;
    if let Ok(f) = std::fs::File::options().write(true).open(path) {
        let _ = f.set_modified(SystemTime::now());
    }
    Ok(data)
}

/// Deletes the oldest files in `dir` until the total size is at most `max_bytes`.
/// In-flight `.part` files are ignored. Returns the number of bytes removed.
pub fn prune(dir: &Path, max_bytes: u64) -> io::Result<u64> {
    let mut files: Vec<(SystemTime, u64, PathBuf)> = std::fs::read_dir(dir)?
        .flatten()
        .filter(|e| !e.file_name().to_string_lossy().ends_with(".part"))
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            m.is_file().then(|| (m.modified().unwrap_or(SystemTime::UNIX_EPOCH), m.len(), e.path()))
        })
        .collect();
    let mut total: u64 = files.iter().map(|f| f.1).sum();
    if total <= max_bytes {
        return Ok(0);
    }
    files.sort_by_key(|f| f.0);
    let mut removed = 0;
    for (_, len, p) in files {
        if total <= max_bytes {
            break;
        }
        if std::fs::remove_file(&p).is_ok() {
            total -= len;
            removed += len;
        }
    }
    Ok(removed)
}

/// Total size of the regular files under `p` (recursive).
pub fn dir_size(p: &Path) -> u64 {
    std::fs::read_dir(p)
        .map(|rd| {
            rd.flatten()
                .map(|e| match e.metadata() {
                    Ok(m) if m.is_dir() => dir_size(&e.path()),
                    Ok(m) => m.len(),
                    Err(_) => 0,
                })
                .sum()
        })
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn atomic_write_and_lru_prune() {
        let d = std::env::temp_dir().join(format!("lj-cache-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        let now = SystemTime::now();
        for (i, name) in ["a", "b", "c", "d"].iter().enumerate() {
            let p = d.join(name);
            write_atomic(&p, &[0u8; 100]).unwrap();
            let f = std::fs::File::options().write(true).open(&p).unwrap();
            f.set_modified(now - Duration::from_secs(100 - i as u64 * 10)).unwrap();
        }
        std::fs::write(d.join("x.part"), [0u8; 1000]).unwrap();
        // "a" is the oldest, but reading it makes it the most recently used.
        assert_eq!(read_and_touch(&d.join("a")).unwrap().len(), 100);
        assert_eq!(prune(&d, 250).unwrap(), 200);
        assert!(d.join("a").exists() && d.join("d").exists());
        assert!(!d.join("b").exists() && !d.join("c").exists());
        assert!(d.join("x.part").exists());
        assert_eq!(prune(&d, 250).unwrap(), 0);
        // No temp files are left behind by write_atomic.
        let parts = std::fs::read_dir(&d).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().ends_with(".part")).count();
        assert_eq!(parts, 1);
    }
}
