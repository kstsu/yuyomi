//! Importing cards from files the learner picks: Anki packages (.apkg) and text files (CSV/TSV).
//!
//! The webview never sees the file system or the raw file. Rust shows the native Open dialog, then:
//! - an .apkg (a zip with an SQLite "collection" inside) is read here, and only plain text comes back: the first
//!   two fields of each note as front and back, with HTML removed;
//! - a text file comes back as a string, which the frontend parses (src/lib/deckImport.ts).
//!
//! An .apkg is untrusted input, so:
//! - sizes are capped before anything is read (the file, the zip's central directory and entry count, and the
//!   unpacked collection, counted while it is unpacked, so a zip bomb stops at the limit);
//! - the zip directory is read here, in one pass with fixed memory, from the single end record that ends the file
//!   (the zip crate is not used for this: it can fall back to other end records than the one that was checked);
//! - only the collection entry is unpacked, by its fixed name, into a fresh private temp folder that is deleted
//!   afterwards (SQLite needs a file; entry names from the zip are never used as paths, so there is no traversal);
//! - SQLite opens the copy with defensive settings: no triggers or views, untrusted schema, size limits, and a
//!   progress handler that stops any query after the time limit;
//! - the whole import has one deadline (TIME_LIMIT), checked while unpacking, inside SQLite and for every note;
//! - note text is cleaned in one linear pass, which stops once a field has given 16 KB of text.
//!
//! Media (pictures, sound) and scheduling are ignored: every note becomes one new card.

use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use rusqlite::config::DbConfig;
use rusqlite::limits::Limit;
use rusqlite::types::ValueRef;
use rusqlite::{Connection, OpenFlags};
use serde::Serialize;
use tauri::WebviewWindow;
use tauri_plugin_dialog::DialogExt;

/// The longest front and back kept, in characters. Same as FRONT_MAX and BACK_MAX in src/lib/customDecks.ts.
pub const FRONT_MAX: usize = 200;
pub const BACK_MAX: usize = 500;

/// Limits for one import. `DEFAULT` is what the app uses; tests use smaller ones.
#[derive(Clone, Copy, Debug)]
pub struct Limits {
    /// The .apkg file itself. Media makes packages large; we skip media, so the advice is to export without it.
    pub max_file_bytes: u64,
    /// The unpacked collection (SQLite file).
    pub max_collection_bytes: u64,
    /// Zip entries (media files count) and central directory size, checked before the zip is opened.
    pub max_entries: u64,
    pub max_directory_bytes: u64,
    /// Cards returned (one per note). Same as MAX_CUSTOM_CARDS in src/lib/customDecks.ts.
    pub max_cards: usize,
    pub time_limit: Duration,
}

impl Limits {
    pub const DEFAULT: Limits = Limits {
        max_file_bytes: 256 * 1024 * 1024,
        max_collection_bytes: 512 * 1024 * 1024,
        max_entries: 200_000,
        max_directory_bytes: 32 * 1024 * 1024,
        max_cards: 10_000,
        time_limit: Duration::from_secs(60),
    };
}

/// Text files (CSV/TSV) are read whole; a deck of 10,000 cards is well under this.
pub const MAX_TEXT_BYTES: u64 = 8 * 1024 * 1024;
/// A single note field over this is not a flashcard (SQLite stops with "too big" instead of loading it).
const MAX_SQL_VALUE_BYTES: i32 = 16 * 1024 * 1024;
/// Cleaning a field stops once it has given this much text: far more than FRONT_MAX or BACK_MAX characters, and it
/// keeps the memory and the later steps for one note small. The output is capped, not the input, so text after a
/// large inline image or style block is still found; one linear pass over even the largest field SQLite allows is
/// quick, and the deadline is checked for every note.
const MAX_FIELD_TEXT_BYTES: usize = 16 * 1024;
/// zstd window cap for anki21b collections (Anki compresses with small windows; this bounds decoder memory).
const MAX_ZSTD_WINDOW: u64 = 64 * 1024 * 1024;
const FIELD_SEPARATOR: u8 = 0x1f;

/// Collection files inside an .apkg, best first. Packages made by newer Anki versions hold a zstd-compressed
/// "anki21b" and, for old Anki versions, a "collection.anki2" that only contains a note asking to update.
const COLLECTIONS: [(&str, Format); 3] = [
    ("collection.anki21b", Format::Anki21b),
    ("collection.anki21", Format::Anki21),
    ("collection.anki2", Format::Anki2),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Anki21b,
    Anki21,
    Anki2,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ImportedCard {
    pub front: String,
    pub back: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnkiDeck {
    pub cards: Vec<ImportedCard>,
    /// Notes in the package.
    pub total_notes: u64,
    /// Notes left out because the front or back was empty once HTML and media were removed.
    pub skipped: u64,
    /// Cards whose front or back was cut to the length limit.
    pub shortened: u64,
    /// More usable notes than `max_cards`; the rest were not read.
    pub truncated: bool,
    /// The package has media files (they are not imported).
    pub has_media: bool,
    pub format: Format,
}

/// What the learner picked, as the frontend receives it.
#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Picked {
    Anki {
        name: String,
        #[serde(flatten)]
        deck: AnkiDeck,
    },
    Text {
        name: String,
        text: String,
    },
}

#[derive(Debug)]
pub enum ImportError {
    FileTooLarge { limit_mb: u64 },
    TextTooLarge,
    NotAPackage,
    NoCollection,
    CollectionTooLarge,
    TooManyFiles,
    NewFormatUnreadable,
    NotUtf8,
    TimedOut,
    /// Unreadable or malicious content; the detail is logged, not shown.
    Damaged(String),
    Io(io::Error),
}

impl ImportError {
    /// Plain words for the learner (shown as is in the app).
    pub fn message(&self) -> String {
        match self {
            Self::FileTooLarge { limit_mb } => format!(
                "This file is larger than {limit_mb} MB. In Anki, export the deck again without media (uncheck \"Include media\"), then import that file."
            ),
            Self::TextTooLarge => "This text file is larger than 8 MB. Split it into smaller files and import them one by one.".into(),
            Self::NotAPackage => "This is not an Anki deck package (.apkg). In Anki, use File > Export and choose \"Anki Deck Package\".".into(),
            Self::NoCollection => "This package has no cards that kotoba can read.".into(),
            Self::CollectionTooLarge => "The cards in this package take more space than kotoba can import (512 MB).".into(),
            Self::TooManyFiles => "This package holds too many files. In Anki, export the deck again without media (uncheck \"Include media\").".into(),
            Self::NewFormatUnreadable => "This package uses a newer Anki format that could not be read. In Anki, export it again with \"Support older Anki versions\" checked.".into(),
            Self::NotUtf8 => "This text file is not saved as UTF-8. Save it again as UTF-8 (in Excel: \"CSV UTF-8\") and import that file.".into(),
            Self::TimedOut => "Reading this file took longer than a minute, so it was stopped. Try a smaller deck.".into(),
            Self::Damaged(_) => "The deck could not be read. The file may be damaged; export it from Anki again.".into(),
            Self::Io(e) => format!("The file could not be read: {e}"),
        }
    }
}

impl From<io::Error> for ImportError {
    fn from(e: io::Error) -> Self {
        Self::Io(e)
    }
}

impl From<rusqlite::Error> for ImportError {
    fn from(e: rusqlite::Error) -> Self {
        match e.sqlite_error_code() {
            Some(rusqlite::ErrorCode::OperationInterrupted) => Self::TimedOut,
            _ => Self::Damaged(e.to_string()),
        }
    }
}

// ---- the command -------------------------------------------------------------------------------

/// Opens the Open dialog and reads the picked file. Returns None when the learner cancels.
#[tauri::command]
pub async fn deck_import_pick(window: WebviewWindow) -> Result<Option<Picked>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Import cards")
        .add_filter("Anki deck or text file", &["apkg", "csv", "tsv", "txt"])
        .pick_file(move |picked| {
            let _ = tx.send(picked);
        });
    let Some(picked) = rx.await.map_err(|_| "The file dialog closed unexpectedly.".to_string())? else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| format!("This file cannot be opened: {e}"))?;
    let limits = Limits::DEFAULT;
    let job = tauri::async_runtime::spawn_blocking(move || read_picked(&path, limits));
    // The deadline is enforced inside the job; this is only a backstop if something blocks outside it.
    match tokio::time::timeout(limits.time_limit + Duration::from_secs(10), job).await {
        Ok(Ok(Ok(p))) => Ok(Some(p)),
        Ok(Ok(Err(e))) => {
            if let ImportError::Damaged(detail) = &e {
                eprintln!("deck import: {detail}");
            }
            Err(e.message())
        }
        Ok(Err(e)) => Err(format!("The import stopped unexpectedly: {e}")),
        Err(_) => Err(ImportError::TimedOut.message()),
    }
}

fn read_picked(path: &Path, limits: Limits) -> Result<Picked, ImportError> {
    let name = display_name(path);
    let ext = path.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    if ext == "apkg" {
        let deadline = Instant::now() + limits.time_limit;
        Ok(Picked::Anki { name, deck: parse_apkg(path, limits, deadline)? })
    } else {
        Ok(Picked::Text { name, text: read_text_file(path, MAX_TEXT_BYTES)? })
    }
}

/// The file name for display only (never used as a path): plain characters, at most 80.
fn display_name(path: &Path) -> String {
    path.file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .chars()
        .filter(|c| !c.is_control())
        .take(80)
        .collect()
}

// ---- text files --------------------------------------------------------------------------------

pub fn read_text_file(path: &Path, max: u64) -> Result<String, ImportError> {
    let file = std::fs::File::open(path)?;
    if file.metadata()?.len() > max {
        return Err(ImportError::TextTooLarge);
    }
    let mut bytes = Vec::new();
    file.take(max + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > max {
        return Err(ImportError::TextTooLarge);
    }
    decode_text(bytes)
}

/// UTF-8 (a BOM is left for the parser to drop), or UTF-16 with a BOM (Excel's "Unicode text").
pub fn decode_text(bytes: Vec<u8>) -> Result<String, ImportError> {
    let utf16 = |be: bool| -> Result<String, ImportError> {
        let units: Vec<u16> = bytes[2..]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|&c| if be { u16::from_be_bytes(c) } else { u16::from_le_bytes(c) })
            .collect();
        String::from_utf16(&units).map_err(|_| ImportError::NotUtf8)
    };
    match bytes.get(..2) {
        Some([0xFF, 0xFE]) => utf16(false),
        Some([0xFE, 0xFF]) => utf16(true),
        _ => String::from_utf8(bytes).map_err(|_| ImportError::NotUtf8),
    }
}

// ---- .apkg -------------------------------------------------------------------------------------

pub fn parse_apkg(path: &Path, limits: Limits, deadline: Instant) -> Result<AnkiDeck, ImportError> {
    let mut file = std::fs::File::open(path)?;
    let len = file.metadata()?.len();
    if len > limits.max_file_bytes {
        return Err(ImportError::FileTooLarge { limit_mb: limits.max_file_bytes / (1024 * 1024) });
    }
    let directory = read_directory(&mut file, len, limits, deadline)?;
    read_package(&mut file, &directory, limits, deadline, &std::env::temp_dir())
}

/// Unpacks the package's collection into a fresh private folder inside `temp_parent` and reads its notes.
fn read_package<R: Read + Seek>(
    r: &mut R,
    directory: &Directory,
    limits: Limits,
    deadline: Instant,
    temp_parent: &Path,
) -> Result<AnkiDeck, ImportError> {
    let (format, collection) = directory.collection.ok_or(ImportError::NoCollection)?;
    if collection.size > limits.max_collection_bytes {
        return Err(ImportError::CollectionTooLarge);
    }

    // The folder (and everything SQLite puts in it) is deleted when `dir` goes out of scope, after the
    // connection inside read_collection has been closed. That includes every early return below.
    let dir = tempfile::Builder::new().prefix("kotoba-import-").tempdir_in(temp_parent)?;
    let db_path = dir.path().join("collection.db");
    {
        let mut out = io::BufWriter::new(std::fs::File::create(&db_path)?);
        unpack(r, (format, collection), directory.start, &mut out, limits, deadline)?;
        out.flush()?;
    }
    let mut deck = read_collection(&db_path, limits.max_cards, deadline)?;
    deck.has_media = directory.has_media;
    deck.format = format;
    drop(dir);
    Ok(deck)
}

/// Writes the unpacked collection to `out`: anki21b is zstd data inside the zip entry, the older formats are the
/// SQLite file itself. Either way the zip entry is read to its end, where its CRC-32 is checked.
fn unpack<R: Read + Seek, W: Write>(
    r: &mut R,
    (format, collection): (Format, ZipEntry),
    dir_start: u64,
    out: &mut W,
    limits: Limits,
    deadline: Instant,
) -> Result<(), ImportError> {
    let mut entry = open_entry(r, &collection, dir_start)?;
    if format != Format::Anki21b {
        copy_limited(&mut entry, out, limits.max_collection_bytes, deadline)?;
        return Ok(());
    }
    let mut decoder = ruzstd::decoding::StreamingDecoder::new_with_max_window_size(&mut entry, MAX_ZSTD_WINDOW)
        .map_err(|_| ImportError::NewFormatUnreadable)?;
    copy_limited(&mut decoder, out, limits.max_collection_bytes, deadline).map_err(|e| match e {
        ImportError::Io(_) => ImportError::NewFormatUnreadable,
        other => other,
    })?;
    drop(decoder);
    // The decoder stops reading at the end of the zstd frame, so the entry never reached its end and its CRC-32 was
    // not checked yet. Reading the rest does that; it is bounded like the copy, so data after the frame cannot run
    // long (in a deflated entry it could unpack to far more than its size).
    copy_limited(&mut entry, &mut io::sink(), limits.max_collection_bytes, deadline)?;
    Ok(())
}

/// Copies at most `limit` bytes; more than that (whatever the zip header claimed) is an error. Checks the deadline.
/// Data that fails to read because it is broken (see `read_failure`) is reported as damaged; a failed write stays an
/// I/O error.
pub fn copy_limited<R: Read, W: Write>(r: &mut R, w: &mut W, limit: u64, deadline: Instant) -> Result<u64, ImportError> {
    let mut buf = vec![0u8; 64 * 1024];
    let mut total: u64 = 0;
    loop {
        if Instant::now() >= deadline {
            return Err(ImportError::TimedOut);
        }
        let n = match r.read(&mut buf) {
            Ok(0) => return Ok(total),
            Ok(n) => n,
            Err(e) if e.kind() == io::ErrorKind::Interrupted => continue,
            Err(e) => return Err(read_failure(e)),
        };
        total += n as u64;
        if total > limit {
            return Err(ImportError::CollectionTooLarge);
        }
        w.write_all(&buf[..n])?;
    }
}

/// A wrong checksum (InvalidData), a corrupt deflate stream (InvalidInput) or one that is cut off (UnexpectedEof)
/// means the package is damaged, and the learner is told to export it again. Anything else is the disk's problem.
fn read_failure(e: io::Error) -> ImportError {
    match e.kind() {
        io::ErrorKind::InvalidData | io::ErrorKind::InvalidInput | io::ErrorKind::UnexpectedEof => {
            ImportError::Damaged(format!("collection entry: {e}"))
        }
        _ => ImportError::Io(e),
    }
}

// ---- the zip container -------------------------------------------------------------------------
//
// The zip directory is read here, not by the zip crate. The crate tries every end record in the file, from the
// last one back, until one loads, and it allocates for the entry count a record declares before reading any entry.
// So a check of the last record (or of any record we pick) can never be sure to match what the crate loads. Here
// there is one parser: exactly one end record is accepted, the one whose comment ends the file; the directory it
// points to must end exactly where the end records start; and the directory is streamed with fixed memory.

const EOCD_SIG: [u8; 4] = [0x50, 0x4b, 0x05, 0x06];
const ZIP64_LOCATOR_SIG: [u8; 4] = [0x50, 0x4b, 0x06, 0x07];
const ZIP64_EOCD_SIG: [u8; 4] = [0x50, 0x4b, 0x06, 0x06];
const CENTRAL_SIG: [u8; 4] = [0x50, 0x4b, 0x01, 0x02];
const LOCAL_SIG: [u8; 4] = [0x50, 0x4b, 0x03, 0x04];
const EOCD_LEN: u64 = 22;
const ZIP64_LOCATOR_LEN: u64 = 20;
const ZIP64_EOCD_LEN: u64 = 56;
const CENTRAL_LEN: usize = 46;
const LOCAL_LEN: u64 = 30;
const MAX_COMMENT: u64 = 0xFFFF;
const ZIP64_EXTRA_ID: u16 = 0x0001;
/// A 32-bit size or offset of 0xFFFFFFFF (or a 16-bit count of 0xFFFF) means "see the zip64 record".
const U16_MARK: u64 = 0xFFFF;
const U32_MARK: u64 = 0xFFFF_FFFF;
/// The deadline is checked every this many directory entries.
const DEADLINE_EVERY: u64 = 1024;

fn u16_at(b: &[u8], i: usize) -> u64 {
    u64::from(u16::from_le_bytes([b[i], b[i + 1]]))
}
fn u32_at(b: &[u8], i: usize) -> u64 {
    u64::from(u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]]))
}
fn u64_at(b: &[u8], i: usize) -> u64 {
    let mut a = [0u8; 8];
    a.copy_from_slice(&b[i..i + 8]);
    u64::from_le_bytes(a)
}

/// What an end record says about the central directory.
#[derive(Debug, PartialEq, Eq)]
struct EndRecord {
    entries: u64,
    dir_bytes: u64,
    dir_offset: u64,
    /// Where the end records start: the directory must end exactly here.
    dir_end: u64,
}

/// One entry, as the central directory describes it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct ZipEntry {
    header_offset: u64,
    compressed_size: u64,
    size: u64,
    method: u16,
    flags: u16,
    crc32: u32,
}

/// What the import needs from a package's central directory.
#[derive(Debug)]
struct Directory {
    /// Where the directory starts; the data of every entry lies before it.
    start: u64,
    /// The package has media files (stored under numeric names: "0", "1", ...).
    has_media: bool,
    /// The best collection file in the package (see COLLECTIONS).
    collection: Option<(Format, ZipEntry)>,
}

/// A read that runs out of data means the zip's structure is wrong, not that the disk failed.
fn read_zip(r: &mut impl Read, buf: &mut [u8]) -> Result<(), ImportError> {
    r.read_exact(buf).map_err(|e| match e.kind() {
        io::ErrorKind::UnexpectedEof => ImportError::NotAPackage,
        _ => ImportError::Io(e),
    })
}

/// Finds the one end record kotoba accepts: the last signature whose comment reaches exactly the end of the file.
/// There is no fallback to another record; if this one is wrong, the file is refused.
fn read_end_record<R: Read + Seek>(r: &mut R, len: u64) -> Result<EndRecord, ImportError> {
    if len < EOCD_LEN {
        return Err(ImportError::NotAPackage);
    }
    let tail_len = len.min(EOCD_LEN + MAX_COMMENT);
    let tail_start = len - tail_len;
    r.seek(SeekFrom::Start(tail_start))?;
    let mut tail = vec![0u8; tail_len as usize];
    read_zip(r, &mut tail)?;
    let last = tail.len() - EOCD_LEN as usize;
    let at = (0..=last)
        .rev()
        .find(|&i| tail[i..i + 4] == EOCD_SIG && i as u64 + EOCD_LEN + u16_at(&tail, i + 20) == tail_len)
        .ok_or(ImportError::NotAPackage)?;
    let eocd_at = tail_start + at as u64;
    let (disk, dir_disk) = (u16_at(&tail, at + 4), u16_at(&tail, at + 6));
    let (disk_entries, entries) = (u16_at(&tail, at + 8), u16_at(&tail, at + 10));
    let (dir_bytes, dir_offset) = (u32_at(&tail, at + 12), u32_at(&tail, at + 16));
    let marked = entries == U16_MARK || disk_entries == U16_MARK || dir_bytes == U32_MARK || dir_offset == U32_MARK;

    // Zip64: the real numbers are in the zip64 end record, found through the locator right before this record.
    // Without a locator the record is read as is (a plain zip may hold exactly 65,535 entries).
    let mut locator = [0u8; ZIP64_LOCATOR_LEN as usize];
    let zip64 = marked && eocd_at >= ZIP64_LOCATOR_LEN && {
        r.seek(SeekFrom::Start(eocd_at - ZIP64_LOCATOR_LEN))?;
        read_zip(r, &mut locator)?;
        locator[..4] == ZIP64_LOCATOR_SIG
    };
    if !zip64 {
        if disk != dir_disk || disk_entries != entries {
            return Err(ImportError::NotAPackage); // split across disks
        }
        return Ok(EndRecord { entries, dir_bytes, dir_offset, dir_end: eocd_at });
    }
    let locator_at = eocd_at - ZIP64_LOCATOR_LEN;
    let record_at = u64_at(&locator, 8);
    if u32_at(&locator, 16) > 1 || record_at.checked_add(ZIP64_EOCD_LEN).is_none_or(|end| end > locator_at) {
        return Err(ImportError::NotAPackage);
    }
    r.seek(SeekFrom::Start(record_at))?;
    let mut rec = [0u8; ZIP64_EOCD_LEN as usize];
    read_zip(r, &mut rec)?;
    // The record (with any extensible data) must end where the locator starts.
    let record_end = record_at.checked_add(12).and_then(|n| n.checked_add(u64_at(&rec, 4)));
    if rec[..4] != ZIP64_EOCD_SIG || record_end != Some(locator_at) {
        return Err(ImportError::NotAPackage);
    }
    if u32_at(&rec, 16) != u32_at(&rec, 20) || u64_at(&rec, 24) != u64_at(&rec, 32) {
        return Err(ImportError::NotAPackage); // split across disks
    }
    Ok(EndRecord { entries: u64_at(&rec, 32), dir_bytes: u64_at(&rec, 40), dir_offset: u64_at(&rec, 48), dir_end: record_at })
}

/// Reads the central directory in one pass with fixed memory (one entry at a time, names and extra fields at most
/// 64 KB each), after refusing a directory over the limits. Only the end record found by `read_end_record` is used,
/// and the directory must fill exactly the space between its stated offset and the end records, so the limits apply
/// to every byte that is read.
fn read_directory<R: Read + Seek>(r: &mut R, len: u64, limits: Limits, deadline: Instant) -> Result<Directory, ImportError> {
    let end = read_end_record(r, len)?;
    if end.entries > limits.max_entries || end.dir_bytes > limits.max_directory_bytes || end.dir_bytes > len {
        return Err(ImportError::TooManyFiles);
    }
    if end.dir_offset.checked_add(end.dir_bytes) != Some(end.dir_end) {
        return Err(ImportError::NotAPackage);
    }
    r.seek(SeekFrom::Start(end.dir_offset))?;
    let mut dir = io::BufReader::new(r.take(end.dir_bytes));
    let mut header = [0u8; CENTRAL_LEN];
    let (mut name, mut extra, mut comment) = (Vec::new(), Vec::new(), Vec::new());
    let mut found: Option<(usize, ZipEntry)> = None;
    let mut has_media = false;
    for n in 0..end.entries {
        if n % DEADLINE_EVERY == 0 && Instant::now() >= deadline {
            return Err(ImportError::TimedOut);
        }
        read_zip(&mut dir, &mut header)?;
        if header[..4] != CENTRAL_SIG {
            return Err(ImportError::NotAPackage);
        }
        for (buf, at) in [(&mut name, 28), (&mut extra, 30), (&mut comment, 32)] {
            buf.resize(u16_at(&header, at) as usize, 0);
            read_zip(&mut dir, buf)?;
        }
        has_media |= !name.is_empty() && name.iter().all(u8::is_ascii_digit);
        // Best name first; the same name twice keeps the later entry (as the zip crate did).
        if let Some(rank) = COLLECTIONS.iter().position(|(n, _)| n.as_bytes() == name.as_slice()) {
            if found.is_none_or(|(best, _)| rank <= best) {
                found = Some((rank, central_entry(&header, &extra)?));
            }
        }
    }
    Ok(Directory {
        start: end.dir_offset,
        has_media,
        collection: found.map(|(rank, entry)| (COLLECTIONS[rank].1, entry)),
    })
}

/// The sizes and offset of a central directory entry, taking 0xFFFFFFFF values from its zip64 extra field.
fn central_entry(header: &[u8; CENTRAL_LEN], extra: &[u8]) -> Result<ZipEntry, ImportError> {
    let mut entry = ZipEntry {
        header_offset: u32_at(header, 42),
        compressed_size: u32_at(header, 20),
        size: u32_at(header, 24),
        method: u16_at(header, 10) as u16,
        flags: u16_at(header, 8) as u16,
        crc32: u32_at(header, 16) as u32,
    };
    if ![entry.size, entry.compressed_size, entry.header_offset].contains(&U32_MARK) {
        return Ok(entry);
    }
    // In the zip64 field the values appear in this order, and only for the fields that are marked.
    let mut values = zip64_extra(extra).ok_or(ImportError::NotAPackage)?.as_chunks::<8>().0.iter().map(|&c| u64::from_le_bytes(c));
    for field in [&mut entry.size, &mut entry.compressed_size, &mut entry.header_offset] {
        if *field == U32_MARK {
            *field = values.next().ok_or(ImportError::NotAPackage)?;
        }
    }
    Ok(entry)
}

/// The data of the zip64 field in an entry's extra fields, if there is one and the fields are well formed.
fn zip64_extra(mut extra: &[u8]) -> Option<&[u8]> {
    while extra.len() >= 4 {
        let size = u16_at(extra, 2) as usize;
        let data = extra.get(4..4 + size)?;
        if u16_at(extra, 0) == u64::from(ZIP64_EXTRA_ID) {
            return Some(data);
        }
        extra = &extra[4 + size..];
    }
    None
}

/// The unpacked data of one entry (stored or deflated, the methods Anki uses), with its CRC-32 checked at the end.
fn open_entry<'a, R: Read + Seek>(r: &'a mut R, entry: &ZipEntry, dir_start: u64) -> Result<impl Read + 'a, ImportError> {
    let damaged = |what: &str| ImportError::Damaged(format!("collection entry: {what}"));
    if entry.flags & 1 != 0 {
        return Err(damaged("encrypted"));
    }
    let before_dir = |end: Option<u64>| end.is_some_and(|e| e <= dir_start);
    if !before_dir(entry.header_offset.checked_add(LOCAL_LEN)) {
        return Err(damaged("local header outside the data"));
    }
    r.seek(SeekFrom::Start(entry.header_offset))?;
    let mut local = [0u8; LOCAL_LEN as usize];
    r.read_exact(&mut local)?;
    if local[..4] != LOCAL_SIG {
        return Err(damaged("no local header"));
    }
    let data_start = entry.header_offset + LOCAL_LEN + u16_at(&local, 26) + u16_at(&local, 28);
    if !before_dir(data_start.checked_add(entry.compressed_size)) {
        return Err(damaged("data runs into the directory"));
    }
    r.seek(SeekFrom::Start(data_start))?;
    let raw = io::BufReader::new(r.take(entry.compressed_size));
    let data: Box<dyn Read + 'a> = match entry.method {
        0 => Box::new(raw),
        8 => Box::new(flate2::bufread::DeflateDecoder::new(raw)),
        m => return Err(damaged(&format!("compression method {m}"))),
    };
    Ok(Checksummed { inner: data, crc: crc32fast::Hasher::new(), expected: entry.crc32 })
}

/// Passes data through and fails at the end if its CRC-32 is not the expected one.
struct Checksummed<R> {
    inner: R,
    crc: crc32fast::Hasher,
    expected: u32,
}

impl<R: Read> Read for Checksummed<R> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let n = self.inner.read(buf)?;
        if n == 0 && !buf.is_empty() && self.crc.clone().finalize() != self.expected {
            return Err(io::Error::new(io::ErrorKind::InvalidData, "the collection's checksum does not match"));
        }
        self.crc.update(&buf[..n]);
        Ok(n)
    }
}

/// Opens the unpacked collection with SQLite's settings for untrusted database files and reads the notes.
fn read_collection(path: &PathBuf, max_cards: usize, deadline: Instant) -> Result<AnkiDeck, ImportError> {
    // Read-write (it is our private copy) so a collection saved in WAL mode still opens; query_only below
    // stops any statement from writing.
    let mut conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    harden(&mut conn, deadline)?;
    let kind: Option<String> = conn
        .query_row("SELECT type FROM sqlite_schema WHERE name = 'notes'", [], |r| r.get(0))
        .map(Some)
        .or_else(|e| if matches!(e, rusqlite::Error::QueryReturnedNoRows) { Ok(None) } else { Err(e) })?;
    if kind.as_deref() != Some("table") {
        return Err(ImportError::NoCollection);
    }
    let total_notes: i64 = conn.query_row("SELECT count(*) FROM notes", [], |r| r.get(0))?;
    let mut deck = AnkiDeck {
        cards: Vec::new(),
        total_notes: total_notes.max(0) as u64,
        skipped: 0,
        shortened: 0,
        truncated: false,
        has_media: false,
        format: Format::Anki2,
    };
    {
        let mut stmt = conn.prepare("SELECT flds FROM notes ORDER BY id")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            // SQLite's progress handler only runs inside SQLite; this stops the Rust side too, so an abandoned
            // import ends (and its temp folder is deleted) at the deadline.
            if Instant::now() >= deadline {
                return Err(ImportError::TimedOut);
            }
            if deck.cards.len() >= max_cards {
                deck.truncated = true;
                break;
            }
            let raw = match row.get_ref(0)? {
                ValueRef::Text(b) | ValueRef::Blob(b) => b,
                _ => &[],
            };
            match note_to_card(raw) {
                Some((card, shortened)) => {
                    deck.shortened += u64::from(shortened);
                    deck.cards.push(card);
                }
                None => deck.skipped += 1,
            }
        }
    }
    Ok(deck)
}

fn harden(conn: &mut Connection, deadline: Instant) -> Result<(), ImportError> {
    conn.set_db_config(DbConfig::SQLITE_DBCONFIG_DEFENSIVE, true)?;
    conn.set_db_config(DbConfig::SQLITE_DBCONFIG_TRUSTED_SCHEMA, false)?;
    conn.set_db_config(DbConfig::SQLITE_DBCONFIG_ENABLE_TRIGGER, false)?;
    conn.set_db_config(DbConfig::SQLITE_DBCONFIG_ENABLE_VIEW, false)?;
    conn.set_limit(Limit::SQLITE_LIMIT_LENGTH, MAX_SQL_VALUE_BYTES)?;
    conn.set_limit(Limit::SQLITE_LIMIT_SQL_LENGTH, 10_000)?;
    conn.set_limit(Limit::SQLITE_LIMIT_ATTACHED, 0)?;
    conn.set_limit(Limit::SQLITE_LIMIT_EXPR_DEPTH, 100)?;
    conn.pragma_update(None, "cell_size_check", true)?;
    conn.pragma_update(None, "mmap_size", 0)?;
    conn.pragma_update(None, "query_only", true)?;
    conn.progress_handler(1000, Some(move || Instant::now() >= deadline))?;
    Ok(())
}

/// First field = front, second = back, both as plain text. None when either is empty. Returns whether a field was cut.
pub fn note_to_card(flds: &[u8]) -> Option<(ImportedCard, bool)> {
    let mut fields = flds.split(|&b| b == FIELD_SEPARATOR);
    // Invalid UTF-8 is replaced. The whole field is cleaned, however long (see MAX_FIELD_TEXT_BYTES).
    let front = plain_text(&String::from_utf8_lossy(fields.next().unwrap_or_default()));
    let back = plain_text(&String::from_utf8_lossy(fields.next().unwrap_or_default()));
    if front.is_empty() || back.is_empty() {
        return None;
    }
    let (front, cut_front) = clamp_chars(front, FRONT_MAX);
    let (back, cut_back) = clamp_chars(back, BACK_MAX);
    Some((ImportedCard { front, back }, cut_front || cut_back))
}

/// At most `max` characters (whole characters, never a split code point); trailing space trimmed after a cut.
pub fn clamp_chars(s: String, max: usize) -> (String, bool) {
    match s.char_indices().nth(max) {
        None => (s, false),
        Some((i, _)) => (s[..i].trim_end().to_string(), true),
    }
}

// ---- HTML to text ------------------------------------------------------------------------------

/// Tags whose content is never text.
const SKIP_CONTENT: [&str; 4] = ["script", "style", "head", "title"];
/// Tags that end a line.
const LINE_BREAKS: [&str; 13] = ["br", "div", "p", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol"];

/// An Anki field as plain text: tags removed (block tags become line breaks), entities decoded once, media
/// references and cloze markers removed, whitespace tidied, control characters dropped. The result is only ever
/// shown as text, never as HTML. Only the first MAX_FIELD_TEXT_BYTES of text are kept.
pub fn plain_text(html: &str) -> String {
    let text = strip_tags(html, MAX_FIELD_TEXT_BYTES);
    let text = remove_sound_tags(&text);
    let text = unwrap_cloze(&text);
    tidy_whitespace(&text)
}

/// One pass over the text: every search starts where the previous one stopped, and the text it passes over is
/// consumed, so the work grows linearly with the length (hostile input like "<<<<…>" or "&&&&…" included).
/// Stops once the text holds `max_out` bytes (whole characters; a tag or entity may add a few more), so markup of
/// any size is skipped but the text kept never grows past the cap.
fn strip_tags(html: &str, max_out: usize) -> String {
    let bytes = html.as_bytes();
    let mut out = String::with_capacity(html.len().min(max_out));
    let mut i = 0;
    // From this index on there is no ">" at all: remembered so a run of unclosed tags stays linear.
    let mut no_close_from = html.len();
    while i < html.len() && out.len() < max_out {
        match bytes[i] {
            b'<' => {
                if html[i..].starts_with("<!--") {
                    i = html[i + 4..].find("-->").map_or(html.len(), |end| i + 4 + end + 3);
                    continue;
                }
                let slashes = bytes[i + 1..].iter().take_while(|&&b| b == b'/').count();
                let name_start = i + 1 + slashes;
                let name_len = bytes[name_start..].iter().take_while(|b| b.is_ascii_alphanumeric()).count();
                let name = &html[name_start..name_start + name_len];
                let end = if name.is_empty() || i >= no_close_from { None } else { html[i..].find('>').map(|e| i + e) };
                let Some(end) = end else {
                    if !name.is_empty() {
                        no_close_from = i;
                    }
                    // A lone "<" (as in "a < b"), or "<" followed by something that is not a tag name ("<3",
                    // "< b>"): keep as text.
                    out.push('<');
                    i += 1;
                    continue;
                };
                i = end + 1;
                if slashes == 0 && SKIP_CONTENT.iter().any(|t| name.eq_ignore_ascii_case(t)) {
                    i = match find_closing_tag(&html[i..], name) {
                        Some(at) => html[i + at..].find('>').map_or(html.len(), |j| i + at + j + 1),
                        None => html.len(),
                    };
                    continue;
                }
                // <br> is always a line break; block tags start or end a line ("</div><div>" is one break).
                let is_block = LINE_BREAKS.iter().any(|t| name.eq_ignore_ascii_case(t));
                if name.eq_ignore_ascii_case("br") || (is_block && !out.ends_with('\n')) {
                    out.push('\n');
                }
            }
            b'&' => {
                let (entity, used) = decode_entity(&html[i..]);
                match entity {
                    Entity::Char(ch) => out.push(ch),
                    Entity::Drop => {}
                    Entity::Literal => out.push('&'),
                }
                i += used;
            }
            _ => {
                // Plain text up to the next tag or entity, copied in one go.
                let next = bytes[i..].iter().position(|&b| b == b'<' || b == b'&').map_or(html.len(), |p| i + p);
                let room = max_out - out.len();
                if next - i > room {
                    out.push_str(&html[i..html.floor_char_boundary(i + room)]);
                    break;
                }
                out.push_str(&html[i..next]);
                i = next;
            }
        }
    }
    out
}

/// Where "</name" starts in `s`, ignoring ASCII case (so "</SCRIPT" closes "<script"), without copying `s`.
fn find_closing_tag(s: &str, name: &str) -> Option<usize> {
    let mut from = 0;
    while let Some(at) = s[from..].find("</") {
        let start = from + at + 2;
        if s.as_bytes().get(start..start + name.len()).is_some_and(|n| n.eq_ignore_ascii_case(name.as_bytes())) {
            return Some(from + at);
        }
        from = start;
    }
    None
}

enum Entity {
    Char(char),
    /// A well-formed numeric entity for a control character or an invalid code point: decodes to nothing.
    Drop,
    /// Not an entity ("&" in "salt & pepper"): the "&" stays as text.
    Literal,
}

/// Decodes the entity at the start of `s` (which starts with '&') and says how many bytes it used.
fn decode_entity(s: &str) -> (Entity, usize) {
    // Only the next few bytes can hold the ";" (searching the whole rest made "&&&&…" quadratic).
    let Some(semi) = s.as_bytes()[1..].iter().take(11).position(|&b| b == b';').filter(|&i| i > 0 && i <= 10) else {
        return (Entity::Literal, 1);
    };
    let body = &s[1..1 + semi];
    let used = semi + 2;
    let named = match body {
        "amp" => Some('&'),
        "lt" => Some('<'),
        "gt" => Some('>'),
        "quot" => Some('"'),
        "apos" => Some('\''),
        "nbsp" => Some(' '),
        _ => None,
    };
    if let Some(c) = named {
        return (Entity::Char(c), used);
    }
    let code = if let Some(hex) = body.strip_prefix("#x").or_else(|| body.strip_prefix("#X")) {
        u32::from_str_radix(hex, 16).ok()
    } else if let Some(dec) = body.strip_prefix('#') {
        dec.parse::<u32>().ok()
    } else {
        return (Entity::Literal, 1);
    };
    match code.and_then(char::from_u32) {
        Some(c) if !c.is_control() || c == '\n' || c == '\t' => (Entity::Char(c), used),
        _ => (Entity::Drop, used),
    }
}

/// Removes Anki media references like "[sound:word.mp3]" (media is not imported).
fn remove_sound_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find("[sound:") {
        out.push_str(&rest[..i]);
        match rest[i..].find(']') {
            Some(j) => rest = &rest[i + j + 1..],
            None => {
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

/// "{{c1::answer::hint}}" becomes "answer" (cloze notes are imported as plain text).
fn unwrap_cloze(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    // Once a search for "}}" has failed, no later marker can close either: remembered so a run of unclosed
    // markers ("{{c1::{{c1::…") stays linear.
    let mut can_close = true;
    while let Some(i) = rest.find("{{c") {
        out.push_str(&rest[..i]);
        let after = &rest[i + 3..];
        let digits = after.bytes().take_while(u8::is_ascii_digit).count();
        let body_start = digits + 2;
        if can_close && digits > 0 && after[digits..].starts_with("::") {
            match after[body_start..].find("}}") {
                Some(end) => {
                    let body = &after[body_start..body_start + end];
                    out.push_str(body.split("::").next().unwrap_or(""));
                    rest = &after[body_start + end + 2..];
                    continue;
                }
                None => can_close = false,
            }
        }
        out.push_str("{{c");
        rest = after;
    }
    out.push_str(rest);
    out
}

/// Spaces collapsed, lines trimmed, at most one empty line in a row, control characters removed.
fn tidy_whitespace(s: &str) -> String {
    let mut lines: Vec<String> = Vec::new();
    for line in s.split('\n') {
        let clean: String = line
            .chars()
            .map(|c| if c.is_whitespace() { ' ' } else { c })
            .filter(|c| !c.is_control())
            .collect();
        let collapsed = clean.split(' ').filter(|w| !w.is_empty()).collect::<Vec<_>>().join(" ");
        if collapsed.is_empty() && lines.last().is_none_or(|l| l.is_empty()) {
            continue;
        }
        lines.push(collapsed);
    }
    while lines.last().is_some_and(|l| l.is_empty()) {
        lines.pop();
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn far() -> Instant {
        Instant::now() + Duration::from_secs(60)
    }

    // ---- text cleaning

    #[test]
    fn html_becomes_plain_text() {
        assert_eq!(plain_text("<b>猫</b>"), "猫");
        assert_eq!(plain_text("cat<br>a small animal"), "cat\na small animal");
        assert_eq!(plain_text("<div>one</div><div>two</div>"), "one\ntwo");
        assert_eq!(plain_text("one<br><br>two"), "one\n\ntwo");
        assert_eq!(plain_text("<span style=\"color:red\">neko</span>&nbsp;&nbsp;cat"), "neko cat");
    }

    #[test]
    fn entities_are_decoded_once() {
        assert_eq!(plain_text("a &lt;b&gt; &amp; c"), "a <b> & c");
        assert_eq!(plain_text("&amp;lt;"), "&lt;");
        assert_eq!(plain_text("&#29483; &#x732B;"), "猫 猫");
        assert_eq!(plain_text("&unknown; & alone"), "&unknown; & alone");
    }

    #[test]
    fn decoded_markup_stays_text() {
        // An encoded tag is shown as the characters, not turned back into a tag and removed.
        assert_eq!(plain_text("&lt;img src=x onerror=alert(1)&gt;"), "<img src=x onerror=alert(1)>");
    }

    #[test]
    fn bad_numeric_entities_are_dropped() {
        assert_eq!(plain_text("a&#0;b&#xD800;c&#x110000;d"), "abcd");
    }

    #[test]
    fn scripts_styles_and_comments_are_removed_with_their_content() {
        assert_eq!(plain_text("a<script>alert('x')</script>b"), "ab");
        assert_eq!(plain_text("a<STYLE>.x{color:red}</STYLE>b"), "ab");
        assert_eq!(plain_text("a<!-- hidden -->b"), "ab");
        assert_eq!(plain_text("a<script>never closed"), "a");
    }

    #[test]
    fn a_lone_less_than_sign_is_text() {
        assert_eq!(plain_text("1 < 2"), "1 < 2");
        assert_eq!(plain_text("I <3 kana"), "I <3 kana");
        assert_eq!(plain_text("x <b"), "x <b");
    }

    #[test]
    fn media_and_cloze_markers_are_removed() {
        assert_eq!(plain_text("neko [sound:neko.mp3]<img src=\"cat.jpg\">"), "neko");
        assert_eq!(plain_text("{{c1::東京::city}} is big"), "東京 is big");
        assert_eq!(plain_text("{{c2::a}} and {{c10::b}}"), "a and b");
        assert_eq!(plain_text("{{not cloze}}"), "{{not cloze}}");
    }

    #[test]
    fn whitespace_is_tidied_and_controls_dropped() {
        assert_eq!(plain_text("  a \t b  \n\n\n\n c \u{7}"), "a b\n\nc");
        assert_eq!(plain_text("<br><br>"), "");
    }

    #[test]
    fn clamp_keeps_whole_characters() {
        assert_eq!(clamp_chars("猫猫猫".into(), 2), ("猫猫".into(), true));
        assert_eq!(clamp_chars("ab".into(), 2), ("ab".into(), false));
        assert_eq!(clamp_chars("ab cd".into(), 3), ("ab".into(), true));
    }

    #[test]
    fn notes_map_their_first_two_fields() {
        let (card, cut) = note_to_card("猫\u{1f}cat\u{1f}ねこ".as_bytes()).unwrap();
        assert_eq!(card, ImportedCard { front: "猫".into(), back: "cat".into() });
        assert!(!cut);
        assert!(note_to_card(b"only a front").is_none());
        assert!(note_to_card(b"<img src=a.png>\x1fpicture only").is_none());
        let long = "x".repeat(BACK_MAX + 5);
        assert!(note_to_card(format!("a\u{1f}{long}").as_bytes()).unwrap().1);
        assert_eq!(note_to_card(b"a\xff\x1fb").unwrap().0.front, "a\u{fffd}");
    }

    #[test]
    fn unclosed_tags_and_tag_case_keep_their_meaning() {
        assert_eq!(plain_text("x <b y <c> z"), "x z");
        assert_eq!(plain_text("a <b c <d"), "a <b c <d");
        assert_eq!(plain_text("a <b c <d>e"), "a e");
        assert_eq!(plain_text("a<script>x</SCRIPT>b<Style>y</style >c"), "abc");
        assert_eq!(plain_text("a<//br>b</>c"), "a\nb</>c");
        assert_eq!(plain_text("{{c1::a {{c1::b}} c"), "a {{c1 c");
        assert_eq!(plain_text("{{c1::a {{c2::b"), "{{c1::a {{c2::b");
    }

    /// Before the fix each of these took seconds (the time grew with the square of the length): every "<", "&" or
    /// cloze marker searched to the end again, and every script tag copied the rest of the text. A linear pass
    /// takes milliseconds and the old code took tens of seconds, so a five-second bound catches a regression
    /// without failing on a slow machine. Each step is also run without the text cap, which would otherwise end
    /// the inputs that are mostly text early.
    #[test]
    fn hostile_markup_is_cleaned_in_linear_time() {
        const LEN: usize = 512 * 1024;
        let inputs = [
            ("<<<…>", "<".repeat(LEN) + ">"),
            ("<a<a<a…", "<a".repeat(LEN / 2)),
            ("&&&…", "&".repeat(LEN)),
            ("{{c1::{{c1::…", "{{c1::".repeat(LEN / 6)),
            ("<script></script>…", "<script></script>".repeat(LEN / 17)),
        ];
        for (name, input) in inputs {
            let started = Instant::now();
            let text = plain_text(&input);
            let uncapped = unwrap_cloze(&remove_sound_tags(&strip_tags(&input, usize::MAX)));
            let took = started.elapsed();
            assert!(took < Duration::from_secs(5), "{name}: {took:?} for {} bytes", input.len());
            assert!(text.len() <= input.len() && uncapped.len() <= input.len());
        }
    }

    #[test]
    fn only_the_start_of_a_long_field_is_cleaned() {
        let text = strip_tags(&"a".repeat(MAX_FIELD_TEXT_BYTES + 10), MAX_FIELD_TEXT_BYTES);
        assert_eq!(text.len(), MAX_FIELD_TEXT_BYTES);
        // Cut at a character boundary: no replacement character for a split "猫" (3 bytes).
        let text = strip_tags(&"猫".repeat(MAX_FIELD_TEXT_BYTES / 3 + 10), MAX_FIELD_TEXT_BYTES);
        assert!(text.len() > MAX_FIELD_TEXT_BYTES - 3 && text.len() <= MAX_FIELD_TEXT_BYTES);
        assert!(text.chars().all(|c| c == '猫'));
        // Only the text counts toward the cap, not the markup around it.
        let text = strip_tags(&"<b>a</b>".repeat(MAX_FIELD_TEXT_BYTES + 10), MAX_FIELD_TEXT_BYTES);
        assert_eq!(text, "a".repeat(MAX_FIELD_TEXT_BYTES));
        // A field of a megabyte still gives a card, cut to the front's length.
        let (card, cut) = note_to_card(format!("{}\u{1f}b", "x".repeat(1024 * 1024)).as_bytes()).unwrap();
        assert_eq!((card.front.len(), cut), (FRONT_MAX, true));
    }

    /// Before the fix only the first 64 KB of a field were cleaned, so a field that starts with a longer tag (an
    /// image pasted into Anki is stored inline as base64) lost its text and the note was skipped.
    #[test]
    fn text_after_a_large_inline_image_or_style_is_kept() {
        let image = format!("<img src=\"data:image/png;base64,{}\">", "A".repeat(70 * 1024));
        let (card, _) = note_to_card(format!("{image}猫\u{1f}cat").as_bytes()).unwrap();
        assert_eq!(card.front, "猫");
        let style = format!("<style>{}</style>", ".a{color:red}".repeat(10 * 1024));
        let (card, _) = note_to_card(format!("犬\u{1f}{style}dog").as_bytes()).unwrap();
        assert_eq!(card.back, "dog");
    }

    // ---- text files

    #[test]
    fn text_is_utf8_or_utf16_with_a_bom() {
        assert_eq!(decode_text("猫,cat".as_bytes().to_vec()).unwrap(), "猫,cat");
        let le: Vec<u8> = [0xFF, 0xFE].into_iter().chain("ab".encode_utf16().flat_map(u16::to_le_bytes)).collect();
        assert_eq!(decode_text(le).unwrap(), "ab");
        let be: Vec<u8> = [0xFE, 0xFF].into_iter().chain("ab".encode_utf16().flat_map(u16::to_be_bytes)).collect();
        assert_eq!(decode_text(be).unwrap(), "ab");
        assert!(matches!(decode_text(vec![0x82, 0xA0]), Err(ImportError::NotUtf8)));
    }

    #[test]
    fn large_text_files_are_refused() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("big.csv");
        std::fs::write(&p, vec![b'a'; 101]).unwrap();
        assert!(matches!(read_text_file(&p, 100), Err(ImportError::TextTooLarge)));
        assert_eq!(read_text_file(&p, 101).unwrap().len(), 101);
    }

    // ---- limits

    #[test]
    fn copying_stops_at_the_limit_whatever_the_header_says() {
        let mut out = Vec::new();
        let r = copy_limited(&mut Cursor::new(vec![0u8; 1000]), &mut out, 999, far());
        assert!(matches!(r, Err(ImportError::CollectionTooLarge)));
        let mut out = Vec::new();
        assert_eq!(copy_limited(&mut Cursor::new(vec![0u8; 1000]), &mut out, 1000, far()).unwrap(), 1000);
    }

    #[test]
    fn copying_stops_after_the_deadline() {
        let mut out = Vec::new();
        let r = copy_limited(&mut Cursor::new(vec![0u8; 10]), &mut out, 100, Instant::now());
        assert!(matches!(r, Err(ImportError::TimedOut)));
    }

    fn eocd(entries: u16, dir_bytes: u32, dir_offset: u32) -> Vec<u8> {
        let mut v = EOCD_SIG.to_vec();
        v.extend_from_slice(&[0, 0, 0, 0]);
        v.extend_from_slice(&entries.to_le_bytes());
        v.extend_from_slice(&entries.to_le_bytes());
        v.extend_from_slice(&dir_bytes.to_le_bytes());
        v.extend_from_slice(&dir_offset.to_le_bytes());
        v.extend_from_slice(&[0, 0]);
        v
    }

    /// A zip64 end record (no extensible data) and its locator, for a directory of `entries` at `dir_offset`.
    fn zip64_end(record_at: u64, entries: u64, dir_bytes: u64, dir_offset: u64) -> Vec<u8> {
        let mut v = ZIP64_EOCD_SIG.to_vec();
        v.extend_from_slice(&44u64.to_le_bytes()); // record size after this field
        v.extend_from_slice(&[45, 0, 45, 0, 0, 0, 0, 0, 0, 0, 0, 0]); // versions, disk numbers
        for n in [entries, entries, dir_bytes, dir_offset] {
            v.extend_from_slice(&n.to_le_bytes());
        }
        v.extend_from_slice(&ZIP64_LOCATOR_SIG);
        v.extend_from_slice(&0u32.to_le_bytes());
        v.extend_from_slice(&record_at.to_le_bytes());
        v.extend_from_slice(&1u32.to_le_bytes());
        v.extend(eocd(0xFFFF, 0xFFFF_FFFF, 0xFFFF_FFFF));
        v
    }

    /// A zip built by hand with stored entries, so tests control every field. With `zip64`, the directory entries
    /// mark their sizes and offset and carry them in a zip64 extra field, and the end uses zip64 records.
    fn raw_zip(entries: &[(&str, &[u8])], zip64: bool) -> Vec<u8> {
        raw_zip_with(entries, zip64, false)
    }

    /// raw_zip, and with `descriptor` the way streaming writers store entries: flag bit 3 set, zeros for the
    /// checksum and sizes in the local header, and a data descriptor with the real values after the data.
    fn raw_zip_with(entries: &[(&str, &[u8])], zip64: bool, descriptor: bool) -> Vec<u8> {
        const DESCRIPTOR_SIG: [u8; 4] = [0x50, 0x4b, 0x07, 0x08];
        let flags = if descriptor { 0x08 } else { 0 };
        let mut out = Vec::new();
        let mut central = Vec::new();
        for (name, data) in entries {
            let offset = out.len() as u64;
            let (crc, size) = (crc32fast::hash(data), data.len() as u32);
            out.extend_from_slice(&LOCAL_SIG);
            out.extend_from_slice(&[20, 0, flags, 0, 0, 0, 0, 0, 0, 0]); // version, flags, stored, time, date
            let local = if descriptor { [0, 0, 0] } else { [crc, size, size] };
            for n in local {
                out.extend_from_slice(&n.to_le_bytes());
            }
            out.extend_from_slice(&(name.len() as u16).to_le_bytes());
            out.extend_from_slice(&0u16.to_le_bytes());
            out.extend_from_slice(name.as_bytes());
            out.extend_from_slice(data);
            if descriptor {
                out.extend_from_slice(&DESCRIPTOR_SIG);
                out.extend_from_slice(&crc.to_le_bytes());
                for _ in 0..2 {
                    if zip64 {
                        out.extend_from_slice(&u64::from(size).to_le_bytes());
                    } else {
                        out.extend_from_slice(&size.to_le_bytes());
                    }
                }
            }

            let mut extra = Vec::new();
            let (size_field, offset_field) = if zip64 {
                extra.extend_from_slice(&[1, 0, 24, 0]);
                for n in [u64::from(size), u64::from(size), offset] {
                    extra.extend_from_slice(&n.to_le_bytes());
                }
                (u32::MAX, u32::MAX)
            } else {
                (size, offset as u32)
            };
            central.extend_from_slice(&CENTRAL_SIG);
            central.extend_from_slice(&[45, 0, 20, 0, flags, 0, 0, 0, 0, 0, 0, 0]); // versions, flags, stored, time, date
            for n in [crc, size_field, size_field] {
                central.extend_from_slice(&n.to_le_bytes());
            }
            for n in [name.len() as u16, extra.len() as u16, 0, 0, 0] {
                central.extend_from_slice(&n.to_le_bytes());
            }
            central.extend_from_slice(&0u32.to_le_bytes()); // external attributes
            central.extend_from_slice(&offset_field.to_le_bytes());
            central.extend_from_slice(name.as_bytes());
            central.extend_from_slice(&extra);
        }
        let (dir_offset, dir_bytes) = (out.len() as u64, central.len() as u64);
        out.extend(central);
        if zip64 {
            let record_at = out.len() as u64;
            out.extend(zip64_end(record_at, entries.len() as u64, dir_bytes, dir_offset));
        } else {
            out.extend(eocd(entries.len() as u16, dir_bytes as u32, dir_offset as u32));
        }
        out
    }

    /// Where a raw_zip's (plain) directory starts, read from its end record.
    fn dir_offset_of(bytes: &[u8]) -> usize {
        u32_at(bytes, bytes.len() - EOCD_LEN as usize + 16) as usize
    }

    fn write_apkg(dir: &Path, bytes: &[u8]) -> PathBuf {
        let p = dir.join("deck.apkg");
        std::fs::write(&p, bytes).unwrap();
        p
    }

    /// Appends an end record that the zip crate refuses (its directory would start after it), which made the crate
    /// fall back to the package's real, earlier end record, while kotoba's old check read only this last one.
    fn append_bad_last_record(bytes: &mut Vec<u8>) {
        let after_it = (bytes.len() as u64 + EOCD_LEN) as u32;
        bytes.extend(eocd(1, 0, after_it));
    }

    #[test]
    fn central_directory_with_too_many_entries_is_refused() {
        let limits = Limits { max_entries: 2, ..Limits::DEFAULT };
        let two = raw_zip(&[("a", b"1"), ("b", b"2")], false);
        assert!(read_directory(&mut Cursor::new(&two), two.len() as u64, limits, far()).is_ok());
        let three = raw_zip(&[("a", b"1"), ("b", b"2"), ("c", b"3")], false);
        let r = read_directory(&mut Cursor::new(&three), three.len() as u64, limits, far());
        assert!(matches!(r, Err(ImportError::TooManyFiles)));
    }

    #[test]
    fn central_directory_over_the_byte_limit_is_refused() {
        let bytes = raw_zip(&[("a-rather-long-file-name", b"1")], false);
        let limits = Limits { max_directory_bytes: 60, ..Limits::DEFAULT };
        let r = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, limits, far());
        assert!(matches!(r, Err(ImportError::TooManyFiles)));
    }

    #[test]
    fn central_directory_larger_than_the_file_is_refused() {
        let mut bytes = vec![0u8; 100];
        bytes.extend(eocd(1, 5000, 0));
        let r = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::TooManyFiles)));
    }

    #[test]
    fn zip64_end_record_is_checked() {
        // A zip64 record claiming a million entries, its locator, then a plain record pointing to them.
        let bytes = zip64_end(0, 1_000_000, 0, 0);
        let r = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::TooManyFiles)));
    }

    #[test]
    fn files_without_an_end_record_are_not_packages() {
        let junk = vec![7u8; 500];
        assert!(matches!(read_directory(&mut Cursor::new(&junk), 500, Limits::DEFAULT, far()), Err(ImportError::NotAPackage)));
        assert!(matches!(read_directory(&mut Cursor::new(&[1u8; 3]), 3, Limits::DEFAULT, far()), Err(ImportError::NotAPackage)));
    }

    #[test]
    fn a_directory_that_does_not_end_at_the_end_record_is_refused() {
        // Every byte the limits allowed must be the directory: no gap and no overlap before the end record.
        let mut bytes = raw_zip(&[("a", b"1")], false);
        let size_at = bytes.len() - EOCD_LEN as usize + 12;
        bytes[size_at] -= 1;
        let r = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::NotAPackage)));
    }

    #[test]
    fn an_earlier_end_record_is_never_used() {
        // Before the fix, the zip crate fell back to the real record and loaded a directory the check never saw
        // (here over the byte limit; in an attack, millions of entries declared by a zip64 record).
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = raw_zip(&[("collection.anki2", &collection(&["a\u{1f}b"])), ("media", b"{}")], false);
        append_bad_last_record(&mut bytes);
        let limits = Limits { max_directory_bytes: 64, ..Limits::DEFAULT };
        assert!(matches!(parse_apkg(&write_apkg(dir.path(), &bytes), limits, far()), Err(ImportError::NotAPackage)));
    }

    #[test]
    fn an_earlier_zip64_end_record_is_never_used() {
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = raw_zip(&[("collection.anki2", &collection(&["a\u{1f}b"])), ("media", b"{}")], true);
        append_bad_last_record(&mut bytes);
        let limits = Limits { max_directory_bytes: 64, ..Limits::DEFAULT };
        assert!(matches!(parse_apkg(&write_apkg(dir.path(), &bytes), limits, far()), Err(ImportError::NotAPackage)));
    }

    #[test]
    fn reads_plain_and_zip64_packages_built_by_hand() {
        let dir = tempfile::tempdir().unwrap();
        let db = collection(&["猫\u{1f}cat"]);
        for zip64 in [false, true] {
            let bytes = raw_zip(&[("collection.anki2", &db), ("7", b"media")], zip64);
            // The zip crate reads these too, so the hand-built files are valid zips.
            assert_eq!(zip::ZipArchive::new(Cursor::new(&bytes)).unwrap().len(), 2);
            let deck = parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far()).unwrap();
            assert_eq!(deck.cards, vec![ImportedCard { front: "猫".into(), back: "cat".into() }]);
            assert!(deck.has_media);
        }
    }

    #[test]
    fn a_collection_with_a_wrong_checksum_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = raw_zip(&[("collection.anki2", &collection(&["a\u{1f}b"]))], false);
        bytes[(LOCAL_LEN as usize) + "collection.anki2".len() + 100] ^= 0xFF;
        let r = parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::Damaged(_))), "{r:?}");
    }

    /// The zstd decoder stops at the end of its frame and never reads the entry to its end, where the checksum is
    /// checked; before the fix a newer collection with a wrong checksum was imported.
    #[test]
    fn a_newer_collection_with_a_wrong_checksum_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let db = ruzstd::encoding::compress_to_vec(&collection(&["本\u{1f}book"])[..], ruzstd::encoding::CompressionLevel::Fastest);
        let mut bytes = raw_zip(&[("collection.anki21b", &db)], false);
        let crc_at = dir_offset_of(&bytes) + 16;
        bytes[crc_at] ^= 0xFF;
        let r = parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::Damaged(_))), "{r:?}");
    }

    #[test]
    fn a_corrupt_deflate_stream_is_reported_as_damaged() {
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = deflated_zip(&[("collection.anki2", collection(&["a\u{1f}b"]))]);
        // 0xFF starts a deflate block of the reserved type 3, which no decoder accepts.
        let data_at = LOCAL_LEN as usize + u16_at(&bytes, 26) as usize + u16_at(&bytes, 28) as usize;
        bytes[data_at] = 0xFF;
        let r = parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far());
        assert!(matches!(r, Err(ImportError::Damaged(_))), "{r:?}");
        assert!(r.unwrap_err().message().contains("may be damaged"));
    }

    /// Older AnkiDroid versions and other streaming writers leave the sizes and checksum in the local header at
    /// zero (flag bit 3) and write them in a data descriptor after the data; the central directory has them.
    #[test]
    fn reads_entries_with_a_data_descriptor() {
        let dir = tempfile::tempdir().unwrap();
        let db = collection(&["猫\u{1f}cat"]);
        for zip64 in [false, true] {
            let bytes = raw_zip_with(&[("collection.anki2", &db), ("0", b"media")], zip64, true);
            assert_eq!(zip::ZipArchive::new(Cursor::new(&bytes)).unwrap().len(), 2);
            let deck = parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far()).unwrap();
            assert_eq!(deck.cards, vec![ImportedCard { front: "猫".into(), back: "cat".into() }]);
        }
    }

    #[test]
    fn the_temp_folder_is_removed_when_the_import_times_out() {
        let temp_parent = tempfile::tempdir().unwrap();
        let bytes = raw_zip(&[("collection.anki2", &collection(&["a\u{1f}b"]))], false);
        let directory = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, Limits::DEFAULT, far()).unwrap();
        // The directory was read in time; the deadline has passed by the time the collection is unpacked.
        let r = read_package(&mut Cursor::new(&bytes), &directory, Limits::DEFAULT, Instant::now(), temp_parent.path());
        assert!(matches!(r, Err(ImportError::TimedOut)), "{r:?}");
        assert_eq!(std::fs::read_dir(temp_parent.path()).unwrap().count(), 0);
    }

    /// A tiny seeded generator (xorshift64), so the fuzz test below needs no new dependency and a failure replays.
    struct XorShift(u64);

    impl XorShift {
        fn next(&mut self) -> u64 {
            self.0 ^= self.0 << 13;
            self.0 ^= self.0 >> 7;
            self.0 ^= self.0 << 17;
            self.0
        }

        fn below(&mut self, n: usize) -> usize {
            (self.next() % n as u64) as usize
        }
    }

    /// The zip side of an import (directory, entry, unpacking and checksum), without SQLite.
    fn unpack_bytes(bytes: &[u8]) -> Result<(), ImportError> {
        let limits = Limits { max_collection_bytes: 64 * 1024, ..Limits::DEFAULT };
        let directory = read_directory(&mut Cursor::new(bytes), bytes.len() as u64, limits, far())?;
        let collection = directory.collection.ok_or(ImportError::NoCollection)?;
        unpack(&mut Cursor::new(bytes), collection, directory.start, &mut io::sink(), limits, far())
    }

    /// Damaged packages are refused with an error, never a panic: random bytes of valid packages (plain, zip64,
    /// deflated, zstd) are overwritten with random or boundary values, and some are cut short.
    #[test]
    fn damaged_packages_never_panic() {
        let data = b"SQLite format 3\0".repeat(8);
        let zstd = ruzstd::encoding::compress_to_vec(&data[..], ruzstd::encoding::CompressionLevel::Fastest);
        let packages = [
            raw_zip(&[("collection.anki2", &data), ("0", b"media")], false),
            raw_zip(&[("collection.anki21", &data), ("0", b"media")], true),
            raw_zip_with(&[("collection.anki2", &data)], false, true),
            raw_zip(&[("collection.anki21b", &zstd)], false),
            deflated_zip(&[("collection.anki2", data.clone())]),
            deflated_zip(&[("collection.anki21b", zstd.clone())]),
        ];
        for package in &packages {
            assert!(unpack_bytes(package).is_ok());
        }
        let mut rng = XorShift(0x9E37_79B9_7F4A_7C15);
        for round in 0..20_000 {
            let mut bytes = packages[round % packages.len()].clone();
            for _ in 0..=rng.below(4) {
                let at = rng.below(bytes.len());
                bytes[at] = match rng.below(4) {
                    0 => 0,
                    1 => 0xFF,
                    _ => rng.next() as u8,
                };
            }
            if rng.below(8) == 0 {
                let keep = rng.below(bytes.len());
                bytes.truncate(keep);
            }
            let outcome = std::panic::catch_unwind(|| unpack_bytes(&bytes));
            assert!(outcome.is_ok(), "round {round} panicked on {bytes:02x?}");
        }
    }

    #[test]
    fn an_encrypted_collection_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = raw_zip(&[("collection.anki2", &collection(&["a\u{1f}b"]))], false);
        let flags_at = dir_offset_of(&bytes) + 8;
        bytes[flags_at] |= 1;
        assert!(matches!(parse_apkg(&write_apkg(dir.path(), &bytes), Limits::DEFAULT, far()), Err(ImportError::Damaged(_))));
    }

    #[test]
    fn reading_the_directory_stops_after_the_deadline() {
        let bytes = raw_zip(&[("a", b"1")], false);
        let r = read_directory(&mut Cursor::new(&bytes), bytes.len() as u64, Limits::DEFAULT, Instant::now());
        assert!(matches!(r, Err(ImportError::TimedOut)));
    }

    // ---- whole packages

    /// An Anki-like collection: a notes table with the given fields (joined with the 0x1f separator).
    fn collection(notes: &[&str]) -> Vec<u8> {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("c.db");
        let mut conn = Connection::open(&p).unwrap();
        let tx = conn.transaction().unwrap();
        tx.execute_batch("CREATE TABLE notes (id INTEGER PRIMARY KEY, guid TEXT, mid INTEGER, flds TEXT, sfld TEXT)").unwrap();
        for (i, n) in notes.iter().enumerate() {
            tx.execute("INSERT INTO notes (id, flds) VALUES (?1, ?2)", rusqlite::params![i as i64 + 1, n]).unwrap();
        }
        tx.commit().unwrap();
        drop(conn);
        std::fs::read(&p).unwrap()
    }

    /// A package as the zip crate writes it, with deflated entries (like Anki's).
    fn deflated_zip(entries: &[(&str, Vec<u8>)]) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        for (name, data) in entries {
            zip.start_file(*name, opts).unwrap();
            zip.write_all(data).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    fn package(dir: &Path, entries: &[(&str, Vec<u8>)]) -> PathBuf {
        write_apkg(dir, &deflated_zip(entries))
    }

    #[test]
    fn reads_the_notes_of_a_legacy_package() {
        let dir = tempfile::tempdir().unwrap();
        let notes = ["<b>猫</b>\u{1f}cat", "犬\u{1f}dog<br>[sound:inu.mp3]", "\u{1f}no front"];
        let p = package(dir.path(), &[("collection.anki2", collection(&notes)), ("media", b"{}".to_vec()), ("0", vec![1, 2, 3])]);
        let deck = parse_apkg(&p, Limits::DEFAULT, far()).unwrap();
        assert_eq!(deck.cards, vec![
            ImportedCard { front: "猫".into(), back: "cat".into() },
            ImportedCard { front: "犬".into(), back: "dog".into() },
        ]);
        assert_eq!((deck.total_notes, deck.skipped, deck.truncated, deck.has_media), (3, 1, false, true));
        assert_eq!(deck.format, Format::Anki2);
    }

    #[test]
    fn prefers_the_newest_collection_and_reads_zstd() {
        let dir = tempfile::tempdir().unwrap();
        let dummy = collection(&["Please update to the latest Anki version\u{1f}x"]);
        let real = ruzstd::encoding::compress_to_vec(&collection(&["本\u{1f}book"])[..], ruzstd::encoding::CompressionLevel::Fastest);
        let p = package(dir.path(), &[("collection.anki2", dummy), ("collection.anki21b", real)]);
        let deck = parse_apkg(&p, Limits::DEFAULT, far()).unwrap();
        assert_eq!(deck.cards, vec![ImportedCard { front: "本".into(), back: "book".into() }]);
        assert_eq!(deck.format, Format::Anki21b);
        assert!(!deck.has_media);
    }

    #[test]
    fn unreadable_zstd_asks_for_the_older_format() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("collection.anki21b", b"not zstd at all".to_vec())]);
        assert!(matches!(parse_apkg(&p, Limits::DEFAULT, far()), Err(ImportError::NewFormatUnreadable)));
    }

    #[test]
    fn stops_at_the_card_limit() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("collection.anki21", collection(&["a\u{1f}1", "b\u{1f}2", "c\u{1f}3"]))]);
        let deck = parse_apkg(&p, Limits { max_cards: 2, ..Limits::DEFAULT }, far()).unwrap();
        assert_eq!(deck.cards.len(), 2);
        assert!(deck.truncated);
        assert_eq!(deck.total_notes, 3);
    }

    #[test]
    fn refuses_an_oversized_collection_entry() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("collection.anki2", collection(&["a\u{1f}b"]))]);
        let limits = Limits { max_collection_bytes: 100, ..Limits::DEFAULT };
        assert!(matches!(parse_apkg(&p, limits, far()), Err(ImportError::CollectionTooLarge)));
    }

    #[test]
    fn refuses_files_over_the_size_limit() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("collection.anki2", collection(&["a\u{1f}b"]))]);
        let limits = Limits { max_file_bytes: 10, ..Limits::DEFAULT };
        assert!(matches!(parse_apkg(&p, limits, far()), Err(ImportError::FileTooLarge { .. })));
    }

    #[test]
    fn a_zip_without_a_collection_has_no_cards() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("../../evil.txt", b"x".to_vec()), ("media", b"{}".to_vec())]);
        assert!(matches!(parse_apkg(&p, Limits::DEFAULT, far()), Err(ImportError::NoCollection)));
    }

    #[test]
    fn a_non_zip_file_is_not_a_package() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("x.apkg");
        std::fs::write(&p, b"hello, this is text").unwrap();
        assert!(matches!(parse_apkg(&p, Limits::DEFAULT, far()), Err(ImportError::NotAPackage)));
    }

    #[test]
    fn a_notes_view_is_not_run() {
        // A crafted collection where "notes" is a view (it could hide an expensive query): refused, not run.
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("v.db");
        let conn = Connection::open(&db).unwrap();
        conn.execute_batch("CREATE TABLE t (flds TEXT); CREATE VIEW notes AS SELECT flds, 1 AS id FROM t;").unwrap();
        drop(conn);
        let p = package(dir.path(), &[("collection.anki2", std::fs::read(&db).unwrap())]);
        assert!(parse_apkg(&p, Limits::DEFAULT, far()).is_err());
    }

    #[test]
    fn a_damaged_collection_is_reported_not_panicked() {
        let dir = tempfile::tempdir().unwrap();
        let mut bytes = collection(&["a\u{1f}b"]);
        bytes.truncate(200);
        let p = package(dir.path(), &[("collection.anki2", bytes)]);
        assert!(matches!(parse_apkg(&p, Limits::DEFAULT, far()), Err(ImportError::Damaged(_)) | Err(ImportError::NoCollection)));
    }

    #[test]
    fn unpacking_stops_after_the_deadline() {
        let dir = tempfile::tempdir().unwrap();
        let p = package(dir.path(), &[("collection.anki2", collection(&["a\u{1f}b"]))]);
        assert!(matches!(parse_apkg(&p, Limits::DEFAULT, Instant::now()), Err(ImportError::TimedOut)));
    }

    #[test]
    fn sqlite_queries_stop_after_the_deadline() {
        let dir = tempfile::tempdir().unwrap();
        let notes: Vec<String> = (0..3000).map(|i| format!("w{i}\u{1f}m{i}")).collect();
        let refs: Vec<&str> = notes.iter().map(String::as_str).collect();
        let db = dir.path().join("c.db");
        std::fs::write(&db, collection(&refs)).unwrap();
        // The progress handler interrupts the running query once the deadline has passed.
        assert!(matches!(read_collection(&db, 10_000, Instant::now()), Err(ImportError::TimedOut)));
    }

    #[test]
    fn reading_notes_stops_after_the_deadline() {
        // One small note: SQLite finishes before its progress handler ever runs, so only the check for each
        // note (in Rust, where the text is cleaned) can stop the import.
        let dir = tempfile::tempdir().unwrap();
        let db = dir.path().join("c.db");
        std::fs::write(&db, collection(&["a\u{1f}b"])).unwrap();
        assert!(matches!(read_collection(&db, 10_000, Instant::now()), Err(ImportError::TimedOut)));
    }

    #[test]
    fn display_names_are_plain() {
        assert_eq!(display_name(Path::new("C:/decks/Core 2k.apkg")), "Core 2k.apkg");
        assert_eq!(display_name(Path::new("/a/b\u{7}c.csv")), "bc.csv");
    }

    #[test]
    fn picked_files_serialize_for_the_frontend() {
        let text = Picked::Text { name: "a.csv".into(), text: "x".into() };
        assert_eq!(serde_json::to_value(&text).unwrap(), serde_json::json!({ "kind": "text", "name": "a.csv", "text": "x" }));
        let deck = AnkiDeck { cards: vec![], total_notes: 0, skipped: 0, shortened: 0, truncated: false, has_media: true, format: Format::Anki21 };
        let v = serde_json::to_value(Picked::Anki { name: "d.apkg".into(), deck }).unwrap();
        assert_eq!(v["kind"], "anki");
        assert_eq!(v["hasMedia"], true);
        assert_eq!(v["format"], "anki21");
    }
}
