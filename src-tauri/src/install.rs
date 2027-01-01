//! Installation of downloaded engines: platform gating, staged extraction with per-file
//! size and SHA-256 checks, completion markers, busy guards and startup cleanup.
//!
//! An install directory counts as installed only if its `.complete` marker matches the
//! expected bundle exactly (version id + every file's size and hash) and every file has the
//! expected size. Archives are extracted into a sibling `*.staging` directory which is
//! renamed into place only after every file has been verified and the marker written.

use crate::net::hex;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::io::{self, BufWriter, Read, Write};
use std::path::{Path, PathBuf};

/// The systems engines.rs has prebuilt engines for.
pub const PLATFORM_SUPPORTED: bool = cfg!(any(target_os = "macos", all(any(windows, target_os = "linux"), target_arch = "x86_64")));

pub fn ensure_supported(feature: &str) -> Result<(), String> {
    if PLATFORM_SUPPORTED {
        Ok(())
    } else {
        Err(format!("{feature} is not available for this kind of processor yet."))
    }
}

pub const MARKER: &str = ".complete";
const STAGING_SUFFIX: &str = ".staging";
/// Downloaded archives get this ending, so an interrupted install can be cleaned up.
pub const ARCHIVE_SUFFIX: &str = ".archive";

/// One file of an installed bundle (flattened file name, exact size, SHA-256 hex).
#[derive(Debug)]
pub struct FileSpec {
    pub name: &'static str,
    pub size: u64,
    pub sha256: &'static str,
}

/// A versioned set of files extracted from one pinned archive.
#[derive(Debug)]
pub struct Bundle {
    pub id: &'static str,
    pub files: &'static [FileSpec],
}

impl Bundle {
    pub fn marker_text(&self) -> String {
        let mut s = format!("{}\n", self.id);
        for f in self.files {
            s.push_str(&format!("{} {} {}\n", f.name, f.size, f.sha256));
        }
        s
    }

    /// Cheap check: marker matches and every file exists with the right size.
    pub fn is_installed(&self, dir: &Path) -> bool {
        match std::fs::read_to_string(dir.join(MARKER)) {
            Ok(m) if m == self.marker_text() => self
                .files
                .iter()
                .all(|f| std::fs::metadata(dir.join(f.name)).map(|m| m.is_file() && m.len() == f.size).unwrap_or(false)),
            _ => false,
        }
    }

    /// Full check of the selected files (size + SHA-256), e.g. executables and DLLs before
    /// they are spawned or loaded.
    pub fn verify(&self, dir: &Path, select: impl Fn(&FileSpec) -> bool) -> Result<(), String> {
        for f in self.files.iter().filter(|f| select(f)) {
            let p = dir.join(f.name);
            let ok = std::fs::metadata(&p).map(|m| m.len() == f.size).unwrap_or(false)
                && sha256_file(&p).map(|h| h == f.sha256).unwrap_or(false);
            if !ok {
                return Err(format!("{} is damaged or was modified; please reinstall it from Settings", f.name));
            }
        }
        Ok(())
    }
}

/// Executables and libraries: the files worth re-hashing before every load.
pub fn is_code(f: &FileSpec) -> bool {
    let n = f.name.to_ascii_lowercase();
    n == "whisper-cli" || n.ends_with(".exe") || n.ends_with(".dll") || n.ends_with(".dylib") || n.ends_with(".so") || n.contains(".so.")
}

/// Linux archives hold `libx.so.1.2.3` and a link `libx.so.1` to it. Programs ask for the link's name, so the file is
/// installed under that name.
fn installs_as(f: &FileSpec, archived: &str) -> bool {
    archived == f.name
        || (f.name.contains(".so.") && archived.strip_prefix(f.name).is_some_and(|rest| rest.starts_with('.') && rest.chars().all(|c| c == '.' || c.is_ascii_digit())))
}

struct HashWriter<W> {
    inner: W,
    hasher: Sha256,
}

impl<W: Write> Write for HashWriter<W> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let n = self.inner.write(buf)?;
        self.hasher.update(&buf[..n]);
        Ok(n)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.inner.flush()
    }
}

pub fn sha256_file(path: &Path) -> io::Result<String> {
    let mut f = std::fs::File::open(path)?;
    let mut w = HashWriter { inner: io::sink(), hasher: Sha256::new() };
    io::copy(&mut f, &mut w)?;
    Ok(hex(&w.hasher.finalize()))
}

/// False for file names Windows cannot create (reserved device names, forbidden characters,
/// trailing dots/spaces). Such archive entries are skipped instead of aborting extraction.
pub fn valid_windows_name(name: &str) -> bool {
    if name.is_empty() || name.ends_with('.') || name.ends_with(' ') {
        return false;
    }
    if name.chars().any(|c| c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')) {
        return false;
    }
    let stem = name.split('.').next().unwrap_or("").trim_end().to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ((stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.len() == 4
            && stem[3..].chars().all(|c| c.is_ascii_digit() && c != '0'));
    !reserved
}

#[derive(Clone, Copy, Debug)]
pub enum ArchiveKind {
    TarBz2,
    #[cfg_attr(not(target_os = "linux"), allow(dead_code))]
    TarGz,
    #[cfg_attr(not(windows), allow(dead_code))]
    Zip,
}

pub fn staging_path(final_dir: &Path) -> PathBuf {
    let mut s = final_dir.as_os_str().to_owned();
    s.push(STAGING_SUFFIX);
    PathBuf::from(s)
}

/// Extracts the bundle's files (matched by file name, flattened) from `archive` into a staging
/// directory, verifies each one, writes the marker, then swaps the staging directory into
/// `final_dir`. On failure nothing is left behind and `final_dir` is untouched.
pub fn install_archive(kind: ArchiveKind, archive: &Path, final_dir: &Path, bundle: &Bundle) -> Result<(), String> {
    let staging = staging_path(final_dir);
    remove_dir_if_exists(&staging).map_err(|e| format!("could not clear {}: {e}", staging.display()))?;
    std::fs::create_dir_all(&staging).map_err(|e| e.to_string())?;
    let result = (|| {
        let mut done = HashSet::new();
        match kind {
            ArchiveKind::TarBz2 => extract_tar(bzip2::read::BzDecoder::new(open(archive)?), &staging, bundle, &mut done)?,
            ArchiveKind::TarGz => extract_tar(flate2::read::GzDecoder::new(open(archive)?), &staging, bundle, &mut done)?,
            ArchiveKind::Zip => extract_zip(archive, &staging, bundle, &mut done)?,
        }
        if let Some(missing) = bundle.files.iter().find(|f| !done.contains(f.name)) {
            return Err(format!("{} not found in the downloaded archive", missing.name));
        }
        write_synced(&staging.join(MARKER), bundle.marker_text().as_bytes()).map_err(|e| e.to_string())?;
        // Replace any previous (old, partial or damaged) install.
        remove_dir_if_exists(final_dir)
            .map_err(|e| format!("could not replace {} (is it in use? restart the app and retry): {e}", final_dir.display()))?;
        std::fs::rename(&staging, final_dir).map_err(|e| format!("could not finish installing: {e}"))
    })();
    if result.is_err() {
        let _ = std::fs::remove_dir_all(&staging);
    }
    result
}

fn open(archive: &Path) -> Result<io::BufReader<std::fs::File>, String> {
    std::fs::File::open(archive).map(io::BufReader::new).map_err(|e| e.to_string())
}

fn extract_tar(unpacked: impl Read, staging: &Path, bundle: &Bundle, done: &mut HashSet<&'static str>) -> Result<(), String> {
    let mut tar = tar::Archive::new(unpacked);
    for entry in tar.entries().map_err(|e| e.to_string())? {
        let mut entry = entry.map_err(|e| format!("damaged archive: {e}"))?;
        if !entry.header().entry_type().is_file() {
            continue;
        }
        let Some(name) = entry.path().ok().and_then(|p| p.file_name().and_then(|n| n.to_str()).map(str::to_owned)) else {
            continue;
        };
        place(&mut entry, &name, staging, bundle, done)?;
    }
    Ok(())
}

fn extract_zip(archive: &Path, staging: &Path, bundle: &Bundle, done: &mut HashSet<&'static str>) -> Result<(), String> {
    let mut zip = zip::ZipArchive::new(open(archive)?).map_err(|e| e.to_string())?;
    for i in 0..zip.len() {
        // Entries we cannot read (unsupported compression, odd names) are skipped; a wanted
        // file that ends up missing is reported after the loop.
        let Ok(mut entry) = zip.by_index(i) else { continue };
        if entry.is_dir() {
            continue;
        }
        let Some(name) = entry.enclosed_name().and_then(|p| p.file_name().and_then(|n| n.to_str()).map(str::to_owned)) else {
            continue;
        };
        place(&mut entry, &name, staging, bundle, done)?;
    }
    Ok(())
}

/// Streams one archive entry into the staging dir if the bundle wants it, with a size cap
/// and hash check. Duplicates (the sherpa runtime ships each DLL in bin/ and lib/) are skipped.
fn place(reader: &mut impl Read, name: &str, staging: &Path, bundle: &Bundle, done: &mut HashSet<&'static str>) -> Result<(), String> {
    if !valid_windows_name(name) {
        return Ok(());
    }
    let Some(spec) = bundle.files.iter().find(|f| installs_as(f, name)) else { return Ok(()) };
    if done.contains(spec.name) {
        return Ok(());
    }
    let file = std::fs::File::create(staging.join(spec.name)).map_err(|e| e.to_string())?;
    let mut w = HashWriter { inner: BufWriter::new(file), hasher: Sha256::new() };
    let n = io::copy(&mut reader.take(spec.size + 1), &mut w).map_err(|e| format!("{name}: {e}"))?;
    if n != spec.size {
        return Err(format!("{name} has an unexpected size in the archive"));
    }
    if hex(&w.hasher.finalize_reset()) != spec.sha256 {
        return Err(format!("{name} failed its integrity check"));
    }
    let file = w.inner.into_inner().map_err(|e| e.to_string())?;
    #[cfg(unix)]
    if is_code(spec) {
        use std::os::unix::fs::PermissionsExt;
        file.set_permissions(std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
    }
    file.sync_all().map_err(|e| e.to_string())?;
    done.insert(spec.name);
    Ok(())
}

fn write_synced(path: &Path, data: &[u8]) -> io::Result<()> {
    let mut f = std::fs::File::create(path)?;
    f.write_all(data)?;
    f.sync_all()
}

pub fn remove_dir_if_exists(p: &Path) -> io::Result<()> {
    match std::fs::remove_dir_all(p) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        r => r,
    }
}

pub fn remove_file_if_exists(p: &Path) -> io::Result<()> {
    match std::fs::remove_file(p) {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        r => r,
    }
}

/// Guards against concurrent installs/deletes of the same feature (they share fixed
/// `.part`, archive and staging paths).
#[derive(Default)]
pub struct Busy {
    pub tts: tokio::sync::Mutex<()>,
    pub whisper: tokio::sync::Mutex<()>,
    pub native: tokio::sync::Mutex<()>,
}

pub fn try_busy<'a>(m: &'a tokio::sync::Mutex<()>, what: &str) -> Result<tokio::sync::MutexGuard<'a, ()>, String> {
    m.try_lock().map_err(|_| format!("{what} is already in progress"))
}

/// Marker left in the tts dir when files were still locked during a delete.
pub const PENDING_DELETE: &str = ".pending-delete";

/// Removes leftovers from interrupted or older runs: `.part` downloads, staging dirs, archives,
/// whisper temp recordings, and a voice engine whose deletion had to wait for a restart.
pub fn cleanup_stale(app_data: &Path) {
    let whisper = app_data.join("whisper");
    let tts = app_data.join("tts");
    let _ = remove_file_if_exists(&whisper.join("recording.wav")); // fixed name used by v0.1
    let _ = remove_dir_if_exists(&whisper.join("tmp"));
    let _ = remove_file_if_exists(&whisper.join("whisper-bin.zip")); // the archive name used by v0.1
    if tts.join(PENDING_DELETE).exists() {
        let _ = remove_dir_if_exists(&tts);
    }
    for dir in [&whisper, &tts, &app_data.join("tts-cache"), &app_data.join("native-audio")] {
        let Ok(rd) = std::fs::read_dir(dir) else { continue };
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let p = e.path();
            if name.ends_with(STAGING_SUFFIX) {
                let _ = remove_dir_if_exists(&p);
            } else if name.ends_with(".part") || name.ends_with(ARCHIVE_SUFFIX) || name.ends_with(".tar.bz2") {
                let _ = remove_file_if_exists(&p);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmpdir(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lj-install-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    fn spec(name: &'static str, data: &[u8]) -> FileSpec {
        FileSpec { name, size: data.len() as u64, sha256: Box::leak(hex(&Sha256::digest(data)).into_boxed_str()) }
    }

    fn bundle(files: Vec<FileSpec>) -> &'static Bundle {
        Box::leak(Box::new(Bundle { id: "test-1.0", files: Box::leak(files.into_boxed_slice()) }))
    }

    fn make_tar(path: &Path, entries: &[(&str, &[u8])]) {
        let enc = bzip2::write::BzEncoder::new(std::fs::File::create(path).unwrap(), bzip2::Compression::fast());
        let mut b = tar::Builder::new(enc);
        for (name, data) in entries {
            let mut h = tar::Header::new_gnu();
            h.set_size(data.len() as u64);
            h.set_mode(0o644);
            h.set_cksum();
            b.append_data(&mut h, name, *data).unwrap();
        }
        b.into_inner().unwrap().finish().unwrap();
    }

    fn make_zip(path: &Path, entries: &[(&str, &[u8])]) {
        let mut z = zip::ZipWriter::new(std::fs::File::create(path).unwrap());
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
        for (name, data) in entries {
            z.start_file(*name, opts).unwrap();
            z.write_all(data).unwrap();
        }
        z.finish().unwrap();
    }

    #[test]
    fn staged_tar_install_writes_marker_and_dedupes() {
        let d = tmpdir("tar-ok");
        let b = bundle(vec![spec("a.dll", b"alpha"), spec("model.onnx", b"weights")]);
        let archive = d.join("x.tar.bz2");
        make_tar(&archive, &[("pkg/bin/a.dll", b"alpha"), ("pkg/lib/a.dll", b"alpha"), ("pkg/m/model.onnx", b"weights"), ("pkg/README", b"skip")]);
        let out = d.join("lib");
        assert!(!b.is_installed(&out));
        install_archive(ArchiveKind::TarBz2, &archive, &out, b).unwrap();
        assert!(b.is_installed(&out));
        assert!(!staging_path(&out).exists());
        assert!(!out.join("README").exists());
        b.verify(&out, |_| true).unwrap();
        assert_eq!(std::fs::read_to_string(out.join(MARKER)).unwrap(), b.marker_text());
    }

    #[test]
    fn partial_install_is_not_installed_and_is_replaced() {
        let d = tmpdir("tar-partial");
        let b = bundle(vec![spec("a.dll", b"alpha"), spec("b.dll", b"beta")]);
        let out = d.join("lib");
        // An old-style install: files present but no marker.
        std::fs::create_dir_all(&out).unwrap();
        std::fs::write(out.join("a.dll"), b"alpha").unwrap();
        std::fs::write(out.join("b.dll"), b"bet").unwrap();
        assert!(!b.is_installed(&out));
        // Marker present but a file truncated afterwards.
        std::fs::write(out.join(MARKER), b.marker_text()).unwrap();
        assert!(!b.is_installed(&out));
        let archive = d.join("x.tar.bz2");
        make_tar(&archive, &[("a.dll", b"alpha"), ("b.dll", b"beta")]);
        install_archive(ArchiveKind::TarBz2, &archive, &out, b).unwrap();
        assert!(b.is_installed(&out));
        // A different bundle version must not be accepted by the old marker.
        let b2 = Box::leak(Box::new(Bundle { id: "test-2.0", files: b.files }));
        assert!(!b2.is_installed(&out));
    }

    #[test]
    fn bad_hash_or_missing_file_leaves_nothing_behind() {
        let d = tmpdir("tar-bad");
        let b = bundle(vec![spec("a.dll", b"alpha"), spec("b.dll", b"beta")]);
        let out = d.join("lib");
        let archive = d.join("x.tar.bz2");
        make_tar(&archive, &[("a.dll", b"alphX"), ("b.dll", b"beta")]);
        let err = install_archive(ArchiveKind::TarBz2, &archive, &out, b).unwrap_err();
        assert!(err.contains("integrity"), "{err}");
        assert!(!out.exists() && !staging_path(&out).exists());
        make_tar(&archive, &[("a.dll", b"alpha")]);
        let err = install_archive(ArchiveKind::TarBz2, &archive, &out, b).unwrap_err();
        assert!(err.contains("b.dll not found"), "{err}");
        assert!(!out.exists() && !staging_path(&out).exists());
    }

    #[test]
    fn oversized_entry_is_rejected() {
        let d = tmpdir("tar-big");
        let b = bundle(vec![spec("a.dll", b"alpha")]);
        let archive = d.join("x.tar.bz2");
        make_tar(&archive, &[("a.dll", &[b'a'; 4096])]);
        let err = install_archive(ArchiveKind::TarBz2, &archive, &d.join("lib"), b).unwrap_err();
        assert!(err.contains("unexpected size"), "{err}");
    }

    #[test]
    fn zip_install_skips_invalid_names() {
        let d = tmpdir("zip");
        let b = bundle(vec![spec("whisper-cli.exe", b"exe"), spec("ggml.dll", b"ggml")]);
        let archive = d.join("w.zip");
        make_zip(&archive, &[("Release/aux.dll", b"x"), ("Release/bad?.dll", b"x"), ("../evil.dll", b"x"), ("Release/whisper-cli.exe", b"exe"), ("Release/ggml.dll", b"ggml")]);
        let out = d.join("bin");
        install_archive(ArchiveKind::Zip, &archive, &out, b).unwrap();
        assert!(b.is_installed(&out));
        assert!(!d.join("evil.dll").exists());
        // Modified executable is caught by verify but not by the cheap size check.
        std::fs::write(out.join("whisper-cli.exe"), b"EXE").unwrap();
        assert!(b.is_installed(&out));
        assert!(b.verify(&out, is_code).is_err());
    }

    #[test]
    fn linux_libraries_are_installed_under_the_name_programs_ask_for() {
        let d = tmpdir("tar-gz");
        let b = bundle(vec![spec("whisper-cli", b"elf"), spec("libggml.so.1", b"ggml"), spec("libggml-cpu-x64.so", b"cpu")]);
        let archive = d.join("x.tar.gz");
        let mut t = tar::Builder::new(flate2::write::GzEncoder::new(std::fs::File::create(&archive).unwrap(), flate2::Compression::fast()));
        for (name, data) in [("w/libggml.so.10.0", &b"other"[..]), ("w/libggml.so.1.0.0", b"ggml"), ("w/libggml-cpu-x64.so", b"cpu"), ("w/whisper-cli", b"elf")] {
            let mut h = tar::Header::new_gnu();
            h.set_size(data.len() as u64);
            h.set_mode(0o644);
            h.set_cksum();
            t.append_data(&mut h, name, data).unwrap();
        }
        t.into_inner().unwrap().finish().unwrap();
        let out = d.join("bin");
        install_archive(ArchiveKind::TarGz, &archive, &out, b).unwrap();
        b.verify(&out, is_code).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(out.join("whisper-cli")).unwrap().permissions().mode() & 0o777, 0o755);
        }
    }

    #[test]
    fn windows_name_rules() {
        for ok in ["whisper-cli.exe", "ggml-cpu-x64.dll", "tts.json", "LICENSE", "console.dll", "com0.dll"] {
            assert!(valid_windows_name(ok), "{ok}");
        }
        for bad in ["aux.dll", "CON", "nul.txt", "com1.dll", "LPT9", "a:b.dll", "x?.dll", "trailing.", "trailing ", "", "a\u{1}"] {
            assert!(!valid_windows_name(bad), "{bad}");
        }
    }

    #[test]
    fn busy_guard_rejects_second_caller() {
        let busy = Busy::default();
        let g = try_busy(&busy.tts, "Voice engine setup").unwrap();
        assert!(try_busy(&busy.tts, "Voice engine setup").unwrap_err().contains("already in progress"));
        assert!(try_busy(&busy.whisper, "Speech setup").is_ok());
        drop(g);
        assert!(try_busy(&busy.tts, "Voice engine setup").is_ok());
    }

    #[test]
    fn cleanup_removes_leftovers_only() {
        let d = tmpdir("cleanup");
        let (w, t) = (d.join("whisper"), d.join("tts"));
        std::fs::create_dir_all(w.join("tmp")).unwrap();
        std::fs::create_dir_all(t.join("lib.staging")).unwrap();
        std::fs::create_dir_all(t.join("model")).unwrap();
        std::fs::write(w.join("recording.wav"), b"x").unwrap();
        std::fs::write(w.join("ggml-base.bin.part"), b"x").unwrap();
        std::fs::write(w.join("ggml-base.bin"), b"x").unwrap();
        std::fs::write(t.join("runtime.tar.bz2"), b"x").unwrap();
        std::fs::write(w.join("bin.archive"), b"x").unwrap();
        cleanup_stale(&d);
        assert!(!w.join("bin.archive").exists());
        assert!(!w.join("recording.wav").exists() && !w.join("tmp").exists() && !w.join("ggml-base.bin.part").exists());
        assert!(w.join("ggml-base.bin").exists());
        assert!(!t.join("lib.staging").exists() && !t.join("runtime.tar.bz2").exists());
        assert!(t.join("model").exists());
        std::fs::write(t.join(PENDING_DELETE), b"").unwrap();
        cleanup_stale(&d);
        assert!(!t.exists());
    }
}
