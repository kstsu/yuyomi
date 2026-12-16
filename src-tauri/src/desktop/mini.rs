//! The one shared mini window (label "mini", page mini.html) used by quick review and look-up.
//!
//! It is created when needed and destroyed (not hidden) when closed, so it costs no memory while unused. The window
//! never reads or writes progress itself: it asks the main webview through `mini_send` and listens for the answers
//! (see src/lib/miniProtocol.ts).
//! What it should show is kept here, in memory, and handed over by `mini_init`; look-up text never goes into a URL.

use super::selection::Lang;
use super::Desktop;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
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
/// Longest wait for a closing window to be gone before a new one is opened.
const CLOSE_WAIT: Duration = Duration::from_secs(2);
const CLOSE_POLL: Duration = Duration::from_millis(20);
/// The event the main window reads mini window requests from (MINI_REQUEST in src/lib/miniProtocol.ts).
const REQUEST_EVENT: &str = "mini:request";
const REQUEST_KINDS: [&str; 5] = ["hello", "settings", "rate", "add", "has"];
/// Far above the largest real request (a "has" with 20 card ids is under 1 KB).
const MAX_REQUEST_BYTES: usize = 4096;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Problem {
    /// The hotkey was pressed but no text was selected (the copy changed nothing).
    NoSelection,
    EmptyClipboard,
    ClipboardBusy,
    /// The clipboard held something large or unusual; kotoba did not copy, to keep it safe.
    ClipboardKept,
    /// The hotkey was pressed in a terminal and the clipboard has no text: copy first.
    Terminal,
    Unsupported,
}

/// Something the user should know besides the result.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Notice {
    /// A terminal was in front: kotoba sent no keys and looked up the clipboard as it was.
    FromTerminal,
    /// The user's clipboard could not be put back after the copy; it now holds the selection.
    ClipboardNotRestored,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "mode", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Request {
    Review,
    Lookup { text: String, truncated: bool, lang: Option<Lang>, candidates: Vec<String>, notice: Option<Notice> },
    LookupProblem { problem: Problem, notice: Option<Notice> },
}

#[derive(Debug, Clone, Copy)]
pub enum Placement {
    /// Bottom-right of the monitor the cursor is on.
    Corner,
    /// Next to this screen point (physical pixels).
    NearCursor(PhysicalPosition<f64>),
}

/// What the mini window should show. Each request gets a number, so a window that closes late only forgets the
/// requests it was showing, never one that arrived while it was closing.
#[derive(Debug, Default)]
pub struct MiniSlot {
    gen: u64,
    request: Option<Request>,
}

impl MiniSlot {
    pub fn set(&mut self, request: Request) -> u64 {
        self.gen += 1;
        self.request = Some(request);
        self.gen
    }

    pub fn request(&self) -> Option<&Request> {
        self.request.as_ref()
    }

    pub fn gen(&self) -> u64 {
        self.gen
    }

    pub fn clear_upto(&mut self, gen: u64) {
        if self.gen <= gen {
            self.request = None;
        }
    }
}

/// State of the window itself: when it was created or last re-targeted (for the blur grace), a counter that
/// invalidates pending blur checks, which request it was last given, and whether it is closing.
pub struct MiniTiming {
    opened: std::sync::Mutex<Instant>,
    blur_gen: AtomicU64,
    /// One open at a time: two at once could both find no window and both try to create it.
    opening: tokio::sync::Mutex<()>,
    /// Number of the newest request the current window was opened or re-targeted for.
    window_gen: AtomicU64,
    /// Set from the close until the window is destroyed. A closing window is never reused.
    closing: AtomicBool,
}

impl Default for MiniTiming {
    fn default() -> Self {
        Self {
            opened: std::sync::Mutex::new(Instant::now()),
            blur_gen: AtomicU64::new(0),
            opening: tokio::sync::Mutex::new(()),
            window_gen: AtomicU64::new(0),
            closing: AtomicBool::new(false),
        }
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
    app.state::<Desktop>().set_mini_request(request);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = open_window(&app, placement).await {
            eprintln!("mini window could not be opened: {e}");
        }
    });
}

/// Waits (bounded) until a window that is closing is really gone, so it is not reused.
async fn wait_for_close(app: &AppHandle) {
    let timing = app.state::<MiniTiming>();
    if !timing.closing.load(Ordering::SeqCst) {
        return;
    }
    let start = Instant::now();
    while (timing.closing.load(Ordering::SeqCst) || app.get_webview_window(LABEL).is_some()) && start.elapsed() < CLOSE_WAIT {
        tokio::time::sleep(CLOSE_POLL).await;
    }
    timing.closing.store(false, Ordering::SeqCst);
}

/// Reuses the open window: move it and let the page fetch the new request.
fn retarget(app: &AppHandle, w: &WebviewWindow, placement: Placement) -> tauri::Result<()> {
    position(app, w, placement)?;
    app.emit_to(LABEL, "mini:refresh", ())?;
    w.show()?;
    w.set_focus()?;
    Ok(())
}

async fn open_window(app: &AppHandle, placement: Placement) -> tauri::Result<()> {
    let timing = app.state::<MiniTiming>();
    let _serial = timing.opening.lock().await;
    wait_for_close(app).await;
    let desktop = app.state::<Desktop>();
    // The page shows an error when it finds no request, so never open or re-target the window without one (it
    // was already closed again, and forgotten, before this open got its turn).
    if desktop.mini_request().is_none() {
        return Ok(());
    }
    *timing.opened.lock().unwrap_or_else(|e| e.into_inner()) = Instant::now();
    timing.blur_gen.fetch_add(1, Ordering::SeqCst);
    timing.window_gen.store(desktop.mini_gen(), Ordering::SeqCst);
    if let Some(w) = app.get_webview_window(LABEL) {
        return retarget(app, &w, placement);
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
    let w = match builder.build() {
        Ok(w) => w,
        // Still there after all (a close that took longer than CLOSE_WAIT): show the request in it.
        Err(tauri::Error::WindowLabelAlreadyExists(_) | tauri::Error::WebviewLabelAlreadyExists(_)) => {
            let w = app.get_webview_window(LABEL).ok_or(tauri::Error::WindowNotFound)?;
            return retarget(app, &w, placement);
        }
        Err(e) => return Err(e),
    };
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

/// Destroys the mini window (frees its renderer) and forgets what it showed. A request that arrived after the
/// window was last opened is kept: the next open shows it in a new window.
pub fn close(app: &AppHandle) {
    let Some(w) = app.get_webview_window(LABEL) else {
        forget_shown(app);
        return;
    };
    if begin_close(app) {
        if let Err(e) = w.destroy() {
            eprintln!("mini window could not be closed: {e}");
            app.state::<MiniTiming>().closing.store(false, Ordering::SeqCst);
        }
    }
}

fn forget_shown(app: &AppHandle) {
    let gen = app.state::<MiniTiming>().window_gen.load(Ordering::SeqCst);
    app.state::<Desktop>().clear_mini_request_upto(gen);
}

/// Marks the window as closing and forgets what it showed. False when it was already closing.
fn begin_close(app: &AppHandle) -> bool {
    forget_shown(app);
    !app.state::<MiniTiming>().closing.swap(true, Ordering::SeqCst)
}

/// The window is closing on its own (Alt+F4): don't reuse it for a new request.
pub fn on_close_requested(app: &AppHandle) {
    begin_close(app);
}

/// The window is gone: forget what it showed (look-up text) and let a waiting open create a new one.
pub fn on_destroyed(app: &AppHandle) {
    forget_shown(app);
    app.state::<MiniTiming>().closing.store(false, Ordering::SeqCst);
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

/// A request of a known kind and a sane size. The main window still checks every field (parseMiniRequest).
fn relayable(request: &serde_json::Value) -> bool {
    let known = request.get("kind").and_then(|k| k.as_str()).is_some_and(|k| REQUEST_KINDS.contains(&k));
    known && serde_json::to_string(request).is_ok_and(|s| s.len() <= MAX_REQUEST_BYTES)
}

/// Passes a quick review or look-up request on to the main window. The mini window may not emit events itself
/// (capabilities/mini.json), so this is its only way to reach the main window, and only with the kinds above.
#[tauri::command]
pub fn mini_send(app: AppHandle, window: WebviewWindow, request: serde_json::Value) -> Result<(), String> {
    require_mini(&window)?;
    if !relayable(&request) {
        return Err("Unknown request.".into());
    }
    app.emit_to("main", REQUEST_EVENT, request).map_err(|e| e.to_string())
}

/// The main-window pages the mini window may open.
fn allowed_page(page: &str) -> bool {
    matches!(page, "flashcards" | "vocab" | "dashboard" | "settings")
}

/// "Open kotoba" from the mini window: show the main window on an allowed page and close the mini window.
#[tauri::command]
pub fn mini_open_main(app: AppHandle, window: WebviewWindow, page: String) -> Result<(), String> {
    require_mini(&window)?;
    if !allowed_page(&page) {
        return Err("Unknown page.".into());
    }
    crate::show_main(&app, Some(&page));
    close(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_mini_window_opens_only_the_allowed_pages() {
        for page in ["flashcards", "vocab", "dashboard", "settings"] {
            assert!(allowed_page(page), "{page}");
        }
    }

    #[test]
    fn any_other_page_is_refused() {
        for page in ["", "Settings", " settings", "settings ", "path", "../settings", "settings/x", "https://example.com"] {
            assert!(!allowed_page(page), "{page:?}");
        }
    }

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
    fn relays_only_known_request_kinds() {
        for kind in REQUEST_KINDS {
            assert!(relayable(&serde_json::json!({ "id": "a", "kind": kind })), "{kind}");
        }
        assert!(relayable(&serde_json::json!({ "id": "a", "kind": "settings" })));
        assert!(relayable(&serde_json::json!({ "id": "a", "kind": "add", "lang": "ko", "cardId": "v:k1-7" })));
        for bad in [
            serde_json::json!({ "id": "a", "kind": "delete" }),
            serde_json::json!({ "id": "a", "kind": "HELLO" }),
            serde_json::json!({ "id": "a", "kind": 1 }),
            serde_json::json!({ "id": "a" }),
            serde_json::json!("hello"),
            serde_json::json!(["hello"]),
            serde_json::json!(null),
        ] {
            assert!(!relayable(&bad), "{bad}");
        }
    }

    #[test]
    fn refuses_an_oversized_request() {
        let big = serde_json::json!({ "id": "a", "kind": "has", "cardIds": ["x".repeat(MAX_REQUEST_BYTES)] });
        assert!(!relayable(&big));
    }

    #[test]
    fn a_late_close_keeps_a_newer_request() {
        let mut slot = MiniSlot::default();
        let shown = slot.set(Request::Review);
        let newer = slot.set(Request::LookupProblem { problem: Problem::NoSelection, notice: None });
        assert!(newer > shown);
        slot.clear_upto(shown);
        assert_eq!(slot.request(), Some(&Request::LookupProblem { problem: Problem::NoSelection, notice: None }));
        slot.clear_upto(newer);
        assert_eq!(slot.request(), None);
    }

    #[test]
    fn requests_serialize_for_the_page() {
        let r = Request::Lookup { text: "食べた".into(), truncated: false, lang: Some(Lang::Ja), candidates: vec!["食べる".into()], notice: None };
        let v = serde_json::to_value(&r).unwrap();
        assert_eq!(v["mode"], "lookup");
        assert_eq!(v["lang"], "ja");
        assert_eq!(v["candidates"][0], "食べる");
        assert_eq!(v["notice"], serde_json::Value::Null);
        let p = serde_json::to_value(Request::LookupProblem { problem: Problem::Terminal, notice: Some(Notice::ClipboardNotRestored) }).unwrap();
        assert_eq!(p["mode"], "lookupProblem");
        assert_eq!(p["problem"], "terminal");
        assert_eq!(p["notice"], "clipboard-not-restored");
        let n = serde_json::to_value(Request::LookupProblem { problem: Problem::NoSelection, notice: Some(Notice::FromTerminal) }).unwrap();
        assert_eq!((n["problem"].as_str(), n["notice"].as_str()), (Some("no-selection"), Some("from-terminal")));
        assert_eq!(serde_json::to_value(Request::Review).unwrap()["mode"], "review");
    }
}
