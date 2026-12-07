//! Saving images the app draws (the year poster) to a place the user picks.
//!
//! The webview sends the PNG bytes as a raw request body and the suggested file name in a header. The
//! native Save dialog decides the path, so the frontend never gets general file system access.

use tauri::ipc::{InvokeBody, Request};
use tauri::WebviewWindow;
use tauri_plugin_dialog::DialogExt;

const PNG_SIGNATURE: &[u8] = b"\x89PNG\r\n\x1a\n";
/// A 1600x2000 poster is a few hundred KB; anything near this is not one of ours.
const MAX_BYTES: usize = 32 * 1024 * 1024;

/// Keeps a suggested file name to plain, portable characters and makes sure it ends in .png.
fn safe_name(raw: Option<&str>) -> String {
    let cleaned: String = raw
        .unwrap_or("")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ' '))
        .take(80)
        .collect();
    let stem = cleaned.trim().trim_end_matches(".png").trim_matches('.').trim();
    if stem.is_empty() { "poster.png".into() } else { format!("{stem}.png") }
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

    let (tx, rx) = tokio::sync::oneshot::channel();
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Save poster")
        .set_file_name(&name)
        .add_filter("PNG image", &["png"])
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });
    let Some(picked) = rx.await.map_err(|_| "the save dialog closed unexpectedly".to_string())? else {
        return Ok(None);
    };
    let mut path = picked.into_path().map_err(|e| format!("cannot save there: {e}"))?;
    if !path.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) {
        path.set_extension("png");
    }
    tokio::fs::write(&path, bytes).await.map_err(|e| format!("could not save the image: {e}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg(test)]
mod tests {
    use super::safe_name;

    #[test]
    fn names_are_plain_and_end_in_png() {
        assert_eq!(safe_name(Some("japanese-2026")), "japanese-2026.png");
        assert_eq!(safe_name(Some("poster.png")), "poster.png");
        assert_eq!(safe_name(Some("../../evil\\name")), "evilname.png");
        assert_eq!(safe_name(Some("")), "poster.png");
        assert_eq!(safe_name(None), "poster.png");
    }
}
