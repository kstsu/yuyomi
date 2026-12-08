//! The one shared mini window (label "mini", page mini.html) used by quick review and look-up.
//!
//! It is created when needed and destroyed (not hidden) when closed, so it costs no memory while unused. The window
//! never reads or writes progress itself: it asks the main webview over events (see src/lib/miniProtocol.ts).
//! What it should show is kept here, in memory, and handed over by `mini_init`; look-up text never goes into a URL.

use super::selection::Lang;
use super::Desktop;
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

pub const LABEL: &str = "mini";
const WIDTH: f64 = 380.0;
const HEIGHT: f64 = 300.0;
/// Distance from the screen edge (corner placement) or from the cursor, in logical pixels.
const MARGIN: f64 = 16.0;
/// Blurs right after opening are focus churn, not the user leaving.
const BLUR_GRACE: Duration = Duration::from_millis(700);
/// How long the window may stay unfocused before it closes itself.
const BLUR_CLOSE_AFTER: Duration = Duration::from_millis(300);
/// If the page never reports that it painted, show it anyway so it can be closed.
const SHOW_FALLBACK: Duration = Duration::from_millis(1500);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Problem {
    /// The hotkey was pressed but no text was selected (the copy changed nothing).
    NoSelection,
    EmptyClipboard,
    ClipboardBusy,
    /// The clipboard held something large or unusual; kotoba did not copy, to keep it safe.
    ClipboardKept,
    Unsupported,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "mode", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Request {
    Review,
    Lookup { text: String, truncated: bool, lang: Option<Lang>, candidates: Vec<String> },
    LookupProblem { problem: Problem },
}

#[derive(Debug, Clone, Copy)]
pub enum Placement {
    /// Bottom-right of the monitor the cursor is on.
    Corner,
    /// Next to this screen point (physical pixels).
    NearCursor(PhysicalPosition<f64>),
}

/// When the current mini window was created or last re-targeted (for the blur grace), and a counter that
/// invalidates pending blur checks.
pub struct MiniTiming {
    opened: std::sync::Mutex<Instant>,
    blur_gen: AtomicU64,
}

impl Default for MiniTiming {
    fn default() -> Self {
        Self { opened: std::sync::Mutex::new(Instant::now()), blur_gen: AtomicU64::new(0) }
    }
}

/// Window position for a window of `size` (physical px) inside `work` (x, y, w, h). Pure, for tests.
pub fn place(work: (f64, f64, f64, f64), size: (f64, f64), anchor: Option<(f64, f64)>, scale: f64) -> (f64, f64) {
    let (wx, wy, ww, wh) = work;
    let margin = MARGIN * scale;
    let (x, y) = match anchor {
        None => (wx + ww - size.0 - margin, wy + wh - size.1 - margin),
        Some((ax, ay)) => {
            // Below-right of the cursor; flip above or left when it would leave the screen.
            let mut x = ax + margin;
            let mut y = ay + margin;
            if x + size.0 > wx + ww {
                x = ax - margin - size.0;
            }
            if y + size.1 > wy + wh {
                y = ay - margin - size.1;
            }
            (x, y)
        }
    };
    let max_x = (wx + ww - size.0).max(wx);
    let max_y = (wy + wh - size.1).max(wy);
    (x.clamp(wx, max_x), y.clamp(wy, max_y))
}

fn position(app: &AppHandle, w: &WebviewWindow, placement: Placement) -> tauri::Result<()> {
    let point = match placement {
        Placement::NearCursor(p) => p,
        Placement::Corner => app.cursor_position()?,
    };
    let monitor = match app.monitor_from_point(point.x, point.y)? {
        Some(m) => Some(m),
        None => app.primary_monitor()?,
    };
    let Some(m) = monitor else { return Ok(()) };
    let scale = m.scale_factor();
    let size = LogicalSize::new(WIDTH, HEIGHT).to_physical::<f64>(scale);
    let wa = m.work_area();
    let work = (f64::from(wa.position.x), f64::from(wa.position.y), f64::from(wa.size.width), f64::from(wa.size.height));
    let anchor = match placement {
        Placement::NearCursor(p) => Some((p.x, p.y)),
        Placement::Corner => None,
    };
    let (x, y) = place(work, (size.width, size.height), anchor, scale);
    w.set_position(PhysicalPosition::new(x.round() as i32, y.round() as i32))?;
    // Set the size after moving, so a move to a monitor with another scale can't leave it the wrong size.
    w.set_size(PhysicalSize::new(size.width.round() as u32, size.height.round() as u32))?;
    Ok(())
}

/// Shows `request` in the mini window, creating the window if needed (on an async task, never the main thread).
pub fn open(app: &AppHandle, request: Request, placement: Placement) {
    app.state::<Desktop>().set_mini_request(Some(request));
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = open_window(&app, placement) {
            eprintln!("mini window could not be opened: {e}");
        }
    });
}

fn open_window(app: &AppHandle, placement: Placement) -> tauri::Result<()> {
    let timing = app.state::<MiniTiming>();
    *timing.opened.lock().unwrap_or_else(|e| e.into_inner()) = Instant::now();
    timing.blur_gen.fetch_add(1, Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(LABEL) {
        // Reuse the open window: move it and let the page fetch the new request.
        position(app, &w, placement)?;
        app.emit_to(LABEL, "mini:refresh", ())?;
        w.show()?;
        w.set_focus()?;
        return Ok(());
    }
    let mut builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("mini.html".into()))
        .title("kotoba")
        .inner_size(WIDTH, HEIGHT)
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(true)
        .visible(false)
        .focused(true);
    // WebView2 shares one browser process per set of arguments: the mini window must use exactly the main window's
    // (low-memory) arguments, or it would fail to start or spawn a second browser.
    if let Some(args) = app.config().app.windows.iter().find(|w| w.label == "main").and_then(|w| w.additional_browser_args.clone()) {
        builder = builder.additional_browser_args(&args);
    }
    let w = builder.build()?;
    position(app, &w, placement)?;
    let fallback = w.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(SHOW_FALLBACK).await;
        if fallback.is_visible().is_ok_and(|v| !v) {
            let _ = fallback.show();
            let _ = fallback.set_focus();
        }
    });
    Ok(())
}

/// Destroys the mini window (frees its renderer) and forgets what it showed.
pub fn close(app: &AppHandle) {
    app.state::<Desktop>().set_mini_request(None);
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.destroy();
    }
}

/// Window focus changes of the mini window: losing focus for a moment closes it, after the opening grace period.
pub fn on_focus_change(app: &AppHandle, focused: bool) {
    let timing = app.state::<MiniTiming>();
    let gen = timing.blur_gen.fetch_add(1, Ordering::SeqCst) + 1;
    if focused {
        return;
    }
    let opened = *timing.opened.lock().unwrap_or_else(|e| e.into_inner());
    let wait = BLUR_CLOSE_AFTER.max(BLUR_GRACE.saturating_sub(opened.elapsed()));
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(wait).await;
        if app.state::<MiniTiming>().blur_gen.load(Ordering::SeqCst) != gen {
            return; // focused again, or re-opened, in the meantime
        }
        if let Some(w) = app.get_webview_window(LABEL) {
            if w.is_focused().is_ok_and(|f| !f) {
                close(&app);
            }
        }
    });
}

fn require_mini(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == LABEL {
        Ok(())
    } else {
        Err("Only the mini window can do this.".into())
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MiniInit {
    request: Option<Request>,
    appearance: super::Appearance,
}

/// The page asks what to show (on load and after "mini:refresh").
#[tauri::command]
pub fn mini_init(window: WebviewWindow, state: tauri::State<'_, Desktop>) -> Result<MiniInit, String> {
    require_mini(&window)?;
    Ok(MiniInit { request: state.mini_request(), appearance: state.appearance() })
}

/// The page has painted: show and focus the window (it starts hidden so there is no blank flash).
#[tauri::command]
pub fn mini_ready(window: WebviewWindow) -> Result<(), String> {
    require_mini(&window)?;
    window.show().map_err(|e| e.to_string())?;
    window.set_focus().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn mini_close(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    require_mini(&window)?;
    close(&app);
    Ok(())
}

/// "Open kotoba" from the mini window: show the main window on an allowed page and close the mini window.
#[tauri::command]
pub fn mini_open_main(app: AppHandle, window: WebviewWindow, page: String) -> Result<(), String> {
    require_mini(&window)?;
    let page = match page.as_str() {
        "flashcards" | "vocab" | "dashboard" | "settings" => page,
        _ => return Err("Unknown page.".into()),
    };
    crate::show_main(&app, Some(&page));
    close(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: (f64, f64, f64, f64) = (0.0, 0.0, 1920.0, 1040.0);

    #[test]
    fn corner_placement_sits_inside_the_bottom_right() {
        assert_eq!(place(WORK, (380.0, 300.0), None, 1.0), (1920.0 - 380.0 - 16.0, 1040.0 - 300.0 - 16.0));
        assert_eq!(place(WORK, (760.0, 600.0), None, 2.0), (1920.0 - 760.0 - 32.0, 1040.0 - 600.0 - 32.0));
    }

    #[test]
    fn cursor_placement_goes_below_right_and_flips_at_edges() {
        assert_eq!(place(WORK, (380.0, 300.0), Some((100.0, 100.0)), 1.0), (116.0, 116.0));
        let (x, y) = place(WORK, (380.0, 300.0), Some((1900.0, 1000.0)), 1.0);
        assert_eq!((x, y), (1900.0 - 16.0 - 380.0, 1000.0 - 16.0 - 300.0));
    }

    #[test]
    fn placement_never_leaves_the_work_area() {
        let (x, y) = place((100.0, 50.0, 300.0, 200.0), (380.0, 300.0), Some((120.0, 60.0)), 1.0);
        assert_eq!((x, y), (100.0, 50.0));
        let (x, y) = place((-1920.0, 0.0, 1920.0, 1080.0), (380.0, 300.0), Some((-10.0, 5.0)), 1.0);
        assert!(x >= -1920.0 && x + 380.0 <= 0.0 && y >= 0.0);
    }

    #[test]
    fn requests_serialize_for_the_page() {
        let r = Request::Lookup { text: "食べた".into(), truncated: false, lang: Some(Lang::Ja), candidates: vec!["食べる".into()] };
        let v = serde_json::to_value(&r).unwrap();
        assert_eq!(v["mode"], "lookup");
        assert_eq!(v["lang"], "ja");
        assert_eq!(v["candidates"][0], "食べる");
        let p = serde_json::to_value(Request::LookupProblem { problem: Problem::NoSelection }).unwrap();
        assert_eq!(p["mode"], "lookupProblem");
        assert_eq!(p["problem"], "no-selection");
        assert_eq!(serde_json::to_value(Request::Review).unwrap()["mode"], "review");
    }
}
