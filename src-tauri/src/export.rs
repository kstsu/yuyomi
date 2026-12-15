//! Saving files the app makes (the year poster, the progress backup) to a place the user picks.
//!
//! The webview sends the bytes as a raw request body and the suggested file name in a header. The
//! native Save dialog decides the path, so the frontend never gets general file system access.

use tauri::ipc::{InvokeBody, Request};
use tauri::WebviewWindow;
use tauri_plugin_dialog::DialogExt;

const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
/// A 1600x2000 poster is a few hundred KB; anything near this is not one of ours.
const MAX_BYTES: usize = 32 * 1024 * 1024;

/// A progress backup is a few MB at most (the deck limits cap the cards' text); anything near this is not one of ours.
const MAX_JSON_BYTES: usize = 64 * 1024 * 1024;

/// Keeps a suggested file name to plain, portable characters and makes sure it ends in .png.
fn safe_name(raw: Option<&str>) -> String {
    safe_name_ext(raw, "png", "poster")
}

/// Same for any extension: `fallback` is the name when nothing usable is left.
fn safe_name_ext(raw: Option<&str>, ext: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .unwrap_or("")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ' '))
        .take(80)
        .collect();
    let dotted = format!(".{ext}");
    let stem = cleaned.trim().trim_end_matches(dotted.as_str()).trim_matches('.').trim();
    if stem.is_empty() { format!("{fallback}.{ext}") } else { format!("{stem}.{ext}") }
}

/// Asks where to save with the native dialog and writes `bytes` there. None if the user cancelled.
async fn save_with_dialog(window: &WebviewWindow, title: &str, name: &str, kind: &str, ext: &str, bytes: &[u8]) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    window
        .dialog()
        .file()
        .set_parent(window)
        .set_title(title)
        .set_file_name(name)
        .add_filter(kind, &[ext])
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });
    let Some(picked) = rx.await.map_err(|_| "the save dialog closed unexpectedly".to_string())? else {
        return Ok(None);
    };
    let mut path = picked.into_path().map_err(|e| format!("cannot save there: {e}"))?;
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case(ext)) {
        path.set_extension(ext);
    }
    tokio::fs::write(&path, bytes).await.map_err(|e| format!("could not save the file: {e}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// Opens the Save dialog and writes the PNG. Returns the saved path, or None if the user cancelled.
#[tauri::command]
pub async fn save_png(window: WebviewWindow, request: Request<'_>) -> Result<Option<String>, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the image as raw bytes".into());
    };
    if bytes.len() > MAX_BYTES || !bytes.starts_with(PNG_SIGNATURE) {
        return Err("not a PNG image".into());
    }
    let name = safe_name(request.headers().get("x-file-name").and_then(|v| v.to_str().ok()));
    save_with_dialog(&window, "Save poster", &name, "PNG image", "png", bytes).await
}

/// Opens the Save dialog and writes the progress backup. Returns the saved path, or None if the user cancelled.
/// The path comes only from the dialog; the page sends the JSON text and a suggested name.
#[tauri::command]
pub async fn save_json(window: WebviewWindow, request: Request<'_>) -> Result<Option<String>, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected the file as raw bytes".into());
    };
    if !is_json_object(bytes) {
        return Err("not a progress file".into());
    }
    let name = safe_name_ext(request.headers().get("x-file-name").and_then(|v| v.to_str().ok()), "json", "progress");
    save_with_dialog(&window, "Export progress", &name, "JSON file", "json", bytes).await
}

/// Whether the bytes are a JSON object of a sane size (checked without building the value).
fn is_json_object(bytes: &[u8]) -> bool {
    bytes.len() <= MAX_JSON_BYTES
        && bytes.iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'{')
        && serde_json::from_slice::<serde::de::IgnoredAny>(bytes).is_ok()
}

#[cfg(test)]
mod tests {
    use super::{is_json_object, safe_name, safe_name_ext};

    #[test]
    fn names_are_plain_and_end_in_png() {
        assert_eq!(safe_name(Some("japanese-2026")), "japanese-2026.png");
        assert_eq!(safe_name(Some("poster.png")), "poster.png");
        assert_eq!(safe_name(Some("../../evil\\name")), "evilname.png");
        assert_eq!(safe_name(Some("")), "poster.png");
        assert_eq!(safe_name(None), "poster.png");
    }

    #[test]
    fn json_names_are_plain_and_end_in_json() {
        assert_eq!(safe_name_ext(Some("learn-languages-progress-2026-12-15.json"), "json", "progress"), "learn-languages-progress-2026-12-15.json");
        assert_eq!(safe_name_ext(Some("../x\\y"), "json", "progress"), "xy.json");
        assert_eq!(safe_name_ext(None, "json", "progress"), "progress.json");
    }

    #[test]
    fn only_json_objects_are_saved() {
        assert!(is_json_object(b" {\"version\":2}"));
        assert!(!is_json_object(b"[1]"));
        assert!(!is_json_object(b"{broken"));
        assert!(!is_json_object(b""));
        assert!(!is_json_object(b"\x89PNG\r\n\x1a\n"));
    }
}
