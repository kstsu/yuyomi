//! Operating-system pieces of the desktop features: the local clock, idle time, Windows' "busy" state, the
//! clipboard and the simulated copy used by look-up. Mac and Linux need less: see `other` at the end.
//!
//! Privacy: clipboard contents are only touched when the user presses the look-up hotkey (or picks "Look up
//! clipboard" in the tray). They are held in memory just long enough to put them back, and never logged.

use super::nudge::Presence;

pub struct LocalNow {
    /// "YYYY-MM-DD", the same day key the webview uses (src/lib/dates.ts).
    pub day: String,
    pub minute_of_day: u32,
}

/// What a look-up read, and what the user should know about their clipboard.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Captured {
    /// Ok(None): nothing was selected (or the clipboard holds no text).
    pub text: Result<Option<String>, CaptureError>,
    /// The focused window is a terminal, or this is a Mac: no keys were sent and `text` is the clipboard as it was.
    pub from_terminal: bool,
    /// The copy replaced the user's clipboard and it could not be put back.
    pub restore_failed: bool,
}

impl Captured {
    pub fn plain(text: Result<Option<String>, CaptureError>) -> Self {
        Self { text, from_terminal: false, restore_failed: false }
    }
}

/// Why a look-up could not read the selection. The messages never include clipboard contents.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CaptureError {
    /// Another app kept the clipboard open.
    Busy,
    #[cfg_attr(not(windows), allow(dead_code))]
    ClipboardTooLarge,
    #[cfg_attr(not(windows), allow(dead_code))]
    ClipboardUnrestorable,
    /// The system gives no access to the clipboard.
    #[cfg_attr(windows, allow(dead_code))]
    Unsupported,
}

#[cfg(windows)]
pub use win::{capture_selection, idle_secs, local_now, presence, read_clipboard_text, LateCopy};

#[cfg(not(windows))]
pub use other::{capture_selection, idle_secs, local_now, presence, read_clipboard_text, LateCopy};

#[cfg(windows)]
mod win {
    use super::{CaptureError, Captured, LocalNow, Presence};
    use crate::desktop::capture::{self, restorable, vk, CopyOutcome, CopyPhase, CopyPort, SnapshotBudget, Turn};
    use crate::desktop::selection::MAX_READ_UNITS;
    use std::ffi::c_void;
    use std::sync::{Mutex, MutexGuard};
    use std::time::{Duration, Instant};
    use windows_sys::Win32::Foundation::{GlobalFree, HWND, SYSTEMTIME};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardSequenceNumber,
        IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
    use windows_sys::Win32::System::Ole::{
        CF_UNICODETEXT,
    };
    use windows_sys::Win32::System::SystemInformation::{GetLocalTime, GetTickCount};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, GetLastInputInfo, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
        LASTINPUTINFO,
    };
    use windows_sys::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS, QUNS_NOT_PRESENT};
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetClassNameW, GetForegroundWindow};

    /// Putting the clipboard back: tries, and the pause between them. Each try itself waits up to 250 ms for the
    /// clipboard (Clipboard::open), so this gives up after about 1.3 s.
    const RESTORE_TRIES: u32 = 4;
    const RESTORE_PAUSE: Duration = Duration::from_millis(100);

    pub fn local_now() -> LocalNow {
        // SAFETY: GetLocalTime only writes the struct we pass.
        let mut t: SYSTEMTIME = unsafe { std::mem::zeroed() };
        unsafe { GetLocalTime(&mut t) };
        LocalNow {
            day: format!("{:04}-{:02}-{:02}", t.wYear, t.wMonth, t.wDay),
            minute_of_day: u32::from(t.wHour) * 60 + u32::from(t.wMinute),
        }
    }

    /// Seconds since the last keyboard or mouse input anywhere in the session.
    pub fn idle_secs() -> u64 {
        let mut info = LASTINPUTINFO { cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        // SAFETY: cbSize is set as the API requires; the call only writes `info`.
        if unsafe { GetLastInputInfo(&mut info) } == 0 {
            return 0;
        }
        let now = unsafe { GetTickCount() };
        u64::from(now.wrapping_sub(info.dwTime)) / 1000
    }

    /// Full-screen apps, presentations, games and Focus count as busy; a locked screen as away.
    pub fn presence() -> Presence {
        let mut state = 0;
        // SAFETY: writes one enum value.
        if unsafe { SHQueryUserNotificationState(&mut state) } < 0 {
            return Presence::Available; // unknown: the idle check still applies
        }
        match state {
            QUNS_ACCEPTS_NOTIFICATIONS => Presence::Available,
            QUNS_NOT_PRESENT => Presence::Away,
            _ => Presence::Busy,
        }
    }

    /// Holds the clipboard open; closes it on drop, also on early returns.
    struct Clipboard;

    impl Clipboard {
        fn open(owner: HWND) -> Option<Self> {
            for _ in 0..25 {
                // SAFETY: plain Win32 call; a null or foreign owner is allowed.
                if unsafe { OpenClipboard(owner) } != 0 {
                    return Some(Self);
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            None
        }
    }

    impl Drop for Clipboard {
        fn drop(&mut self) {
            // SAFETY: we opened it.
            unsafe { CloseClipboard() };
        }
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Copies a clipboard memory block. Must be called while the clipboard is open.
    fn read_global(handle: *mut c_void, max: usize) -> Option<Vec<u8>> {
        // SAFETY: `handle` came from GetClipboardData for a memory-backed format; size and lock are checked.
        unsafe {
            let size = GlobalSize(handle);
            if size == 0 {
                return None;
            }
            let p = GlobalLock(handle) as *const u8;
            if p.is_null() {
                return None;
            }
            let bytes = std::slice::from_raw_parts(p, size.min(max)).to_vec();
            GlobalUnlock(handle);
            Some(bytes)
        }
    }

    fn set_bytes(format: u32, bytes: &[u8]) -> bool {
        // SAFETY: a fresh movable block of at least bytes.len() is filled and handed to the clipboard, which owns it
        // on success; on failure we free it.
        unsafe {
            let h = GlobalAlloc(GMEM_MOVEABLE, bytes.len().max(1));
            if h.is_null() {
                return false;
            }
            let p = GlobalLock(h) as *mut u8;
            if p.is_null() {
                GlobalFree(h);
                return false;
            }
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), p, bytes.len());
            GlobalUnlock(h);
            if SetClipboardData(format, h).is_null() {
                GlobalFree(h);
                return false;
            }
            true
        }
    }

    /// One clipboard format and its data.
    type Snapshot = Vec<(u32, Vec<u8>)>;

    /// Everything we can put back, in the clipboard's own order. Never holds more than MAX_CLIPBOARD_SNAPSHOT_BYTES.
    fn snapshot(owner: HWND) -> Result<Snapshot, CaptureError> {
        let _open = Clipboard::open(owner).ok_or(CaptureError::Busy)?;
        let mut items = Vec::new();
        let mut budget = SnapshotBudget::default();
        let (mut format, mut listed) = (0u32, false);
        loop {
            // SAFETY: the clipboard is open.
            format = unsafe { EnumClipboardFormats(format) };
            if format == 0 {
                break;
            }
            listed = true;
            if !restorable(format) {
                continue;
            }
            let handle = unsafe { GetClipboardData(format) };
            if handle.is_null() {
                continue;
            }
            if let Some(bytes) = read_global(handle, budget.read_limit()) {
                if !budget.take(bytes.len()) {
                    return Err(CaptureError::ClipboardTooLarge);
                }
                items.push((format, bytes));
            }
        }
        if listed && items.is_empty() {
            return Err(CaptureError::ClipboardUnrestorable);
        }
        Ok(items)
    }

    /// Puts the snapshot back. Each format is freed as soon as it is written, so the snapshot and its copy on the
    /// clipboard are never both held in full. Ok(false): some formats could not be written. Err gives the
    /// snapshot back untouched when the clipboard could not be opened, for another try.
    fn restore(owner: HWND, items: Snapshot) -> Result<bool, Snapshot> {
        let Some(_open) = Clipboard::open(owner) else { return Err(items) };
        let had_items = !items.is_empty();
        // SAFETY: the clipboard is open; EmptyClipboard makes us the owner so SetClipboardData is allowed.
        let mut complete = unsafe { EmptyClipboard() } != 0;
        for (format, bytes) in items {
            complete &= set_bytes(format, &bytes);
        }
        if had_items {
            // The original item is already in Windows' clipboard history; don't add it a second time.
            for name in ["CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"] {
                let w = wide(name);
                let f = unsafe { RegisterClipboardFormatW(w.as_ptr()) };
                if f != 0 && unsafe { IsClipboardFormatAvailable(f) } == 0 {
                    set_bytes(f, &0u32.to_le_bytes());
                }
            }
        }
        Ok(complete)
    }

    /// Restores with a few tries over about a second. False when the user's clipboard was not fully put back.
    fn restore_with_retry(owner: HWND, items: Snapshot) -> bool {
        capture::retry(RESTORE_TRIES, items, |items| restore(owner, items), || std::thread::sleep(RESTORE_PAUSE)).unwrap_or(false)
    }

    fn read_text(owner: HWND) -> Result<Option<String>, CaptureError> {
        let _open = Clipboard::open(owner).ok_or(CaptureError::Busy)?;
        let handle = unsafe { GetClipboardData(u32::from(CF_UNICODETEXT)) };
        if handle.is_null() {
            return Ok(None);
        }
        let Some(bytes) = read_global(handle, MAX_READ_UNITS * 2) else { return Ok(None) };
        let units: Vec<u16> = bytes.as_chunks::<2>().0.iter().map(|&b| u16::from_le_bytes(b)).take_while(|&u| u != 0).collect();
        Ok(Some(String::from_utf16_lossy(&units)))
    }

    fn key_down(vk: u16) -> bool {
        // SAFETY: reads the async key state.
        unsafe { GetAsyncKeyState(i32::from(vk)) < 0 }
    }

    fn key(vk: u16, up: bool) -> INPUT {
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT { wVk: vk, wScan: 0, dwFlags: if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, dwExtraInfo: 0 },
            },
        }
    }

    /// Pause between simulated key events.
    const KEY_GAP: Duration = Duration::from_millis(15);
    /// An unassigned virtual key: pressing it while Alt or Win is held means the later release of Alt or Win
    /// is no longer a lone press, so apps don't open their menu or access keys (the Windows 11 Notepad shows
    /// its key tips and then swallows the Ctrl+C) and Win doesn't open Start. AutoHotkey uses the same key.
    const VK_MASK: u16 = 0xE8;

    fn send_one(input: INPUT) {
        // SAFETY: one valid INPUT.
        unsafe { SendInput(1, &input, std::mem::size_of::<INPUT>() as i32) };
        std::thread::sleep(KEY_GAP);
    }

    /// Call right away on the hotkey, while its modifiers are still held.
    fn mask_menu_keys() {
        if [vk::MENU, vk::LWIN, vk::RWIN].into_iter().any(key_down) {
            send_one(key(VK_MASK, false));
            send_one(key(VK_MASK, true));
        }
    }

    /// Sends Ctrl+C to the focused app (see capture::copy_keys). The user's hotkey modifiers are probably still
    /// held (Ctrl+Alt+L), and Ctrl+Alt+C is not "copy", so it first waits briefly for them to be released.
    fn send_copy() {
        let start = Instant::now();
        while start.elapsed() < Duration::from_millis(600) && (capture::LIFTED.into_iter().any(key_down) || key_down(vk::CONTROL)) {
            std::thread::sleep(capture::COPY_POLL);
        }
        // One event at a time with a short pause: apps that read the live key state (WinUI apps such as the
        // Windows 11 Notepad, some browsers) miss Ctrl when the whole chord arrives in one batch.
        for k in capture::copy_keys(key_down) {
            send_one(key(k.vk, k.up));
        }
    }

    /// Whether the window in front is a terminal, where Ctrl+C stops the running program.
    fn foreground_is_terminal() -> bool {
        // SAFETY: plain Win32 calls; GetClassNameW writes at most `buf.len()` units into our buffer.
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return false;
            }
            let mut buf = [0u16; 256];
            let n = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            n > 0 && capture::is_terminal_class(&String::from_utf16_lossy(&buf[..n as usize]))
        }
    }

    fn clipboard_sequence() -> u32 {
        // SAFETY: no arguments, no side effects.
        unsafe { GetClipboardSequenceNumber() }
    }

    /// Counts look-ups. A newer look-up ends an older one's grace period (its own snapshot then protects the
    /// clipboard). Held while a late copy is restored, so the two never touch the clipboard at the same time.
    static CAPTURES: Mutex<u64> = Mutex::new(0);

    fn captures() -> MutexGuard<'static, u64> {
        CAPTURES.lock().unwrap_or_else(|e| e.into_inner())
    }

    struct WinPort {
        owner: HWND,
        sent_at: Instant,
        id: u64,
    }

    impl CopyPort for WinPort {
        type Saved = Snapshot;
        type Guard = MutexGuard<'static, u64>;
        fn sequence(&self) -> u32 {
            clipboard_sequence()
        }
        fn elapsed(&self) -> Duration {
            self.sent_at.elapsed()
        }
        fn pause(&self, d: Duration) {
            std::thread::sleep(d);
        }
        fn read_text(&self) -> Result<Option<String>, CaptureError> {
            read_text(self.owner)
        }
        fn restore(&self, saved: Snapshot) -> bool {
            restore_with_retry(self.owner, saved)
        }
        fn take_turn(&self) -> Turn<Self::Guard> {
            let current = captures();
            if *current == self.id { Turn::Held(current) } else { Turn::Superseded }
        }
    }

    /// A copy that had not arrived when look-up gave up waiting. The clipboard snapshot is kept until the grace
    /// period ends, so a late copy can still be undone.
    #[must_use = "call wait, or a late copy replaces the user's clipboard"]
    pub struct LateCopy {
        port: WinPort,
        saved: Snapshot,
        before: u32,
    }

    impl LateCopy {
        /// Watches the clipboard until the grace period ends (blocking). If the copy arrives, its text is read and
        /// the user's clipboard put back. None: nothing arrived, or a newer look-up took over.
        pub fn wait(self) -> Option<Captured> {
            match capture::await_copy(&self.port, self.before, self.saved, CopyPhase::Grace) {
                CopyOutcome::Done(captured) => Some(captured),
                CopyOutcome::NoCopy(_) => None,
            }
        }
    }

    pub fn capture_selection(owner: isize) -> (Captured, Option<LateCopy>) {
        let hwnd = owner as HWND;
        if foreground_is_terminal() {
            return (Captured { from_terminal: true, ..Captured::plain(read_text(hwnd)) }, None);
        }
        mask_menu_keys();
        let id = {
            let mut n = captures();
            *n += 1;
            *n
        };
        let saved = match snapshot(hwnd) {
            Ok(s) => s,
            Err(e) => return (Captured::plain(Err(e)), None),
        };
        let before = clipboard_sequence();
        send_copy();
        let port = WinPort { owner: hwnd, sent_at: Instant::now(), id };
        match capture::await_copy(&port, before, saved, CopyPhase::Waiting) {
            CopyOutcome::Done(captured) => (captured, None),
            CopyOutcome::NoCopy(saved) => (Captured::plain(Ok(None)), Some(LateCopy { port, saved, before })),
        }
    }

    /// The clipboard's current text, without changing it (tray: "Look up clipboard").
    pub fn read_clipboard_text(owner: isize) -> Result<Option<String>, CaptureError> {
        read_text(owner as HWND)
    }
}

#[cfg(not(windows))]
mod other {
    use super::{CaptureError, Captured, LocalNow, Presence};
    use arboard::Clipboard;
    use chrono::{Local, Timelike};

    /// Never created: there is no simulated copy outside Windows.
    #[must_use = "call wait, or a late copy replaces the user's clipboard"]
    pub struct LateCopy;

    impl LateCopy {
        pub fn wait(self) -> Option<Captured> {
            None
        }
    }

    pub fn local_now() -> LocalNow {
        let now = Local::now();
        LocalNow { day: now.format("%Y-%m-%d").to_string(), minute_of_day: now.hour() * 60 + now.minute() }
    }

    /// Seconds since the last key press or pointer move.
    #[cfg(target_os = "macos")]
    pub fn idle_secs() -> u64 {
        #[link(name = "CoreGraphics", kind = "framework")]
        extern "C" {
            fn CGEventSourceSecondsSinceLastEventType(state: i32, event: u32) -> f64;
        }
        const COMBINED_SESSION: i32 = 0;
        const ANY_INPUT: u32 = u32::MAX;
        // SAFETY: takes plain numbers and only reads the system's idle time.
        unsafe { CGEventSourceSecondsSinceLastEventType(COMBINED_SESSION, ANY_INPUT) }.max(0.0) as u64
    }
    /// Linux desktops have no common way to ask, so the user always counts as present.
    #[cfg(not(target_os = "macos"))]
    pub fn idle_secs() -> u64 {
        0
    }
    /// Do Not Disturb already holds notifications back on these systems.
    pub fn presence() -> Presence {
        Presence::Available
    }

    fn read(get: impl FnOnce(&mut Clipboard) -> Result<String, arboard::Error>) -> Result<Option<String>, CaptureError> {
        match Clipboard::new().and_then(|mut c| get(&mut c)) {
            Ok(text) => Ok(Some(text).filter(|t| !t.trim().is_empty())),
            Err(arboard::Error::ContentNotAvailable) => Ok(None),
            Err(arboard::Error::ClipboardOccupied) => Err(CaptureError::Busy),
            Err(e) => {
                eprintln!("could not read the clipboard: {e}");
                Err(CaptureError::Unsupported)
            }
        }
    }

    /// A Mac app may only press keys for the user after a system permission, so look-up reads what was copied last.
    #[cfg(target_os = "macos")]
    pub fn capture_selection(owner: isize) -> (Captured, Option<LateCopy>) {
        (Captured { text: read_clipboard_text(owner), from_terminal: true, restore_failed: false }, None)
    }
    /// Linux keeps the selected text in a clipboard of its own, so nothing has to be copied.
    #[cfg(not(target_os = "macos"))]
    pub fn capture_selection(_owner: isize) -> (Captured, Option<LateCopy>) {
        use arboard::{GetExtLinux, LinuxClipboardKind};
        (Captured::plain(read(|c| c.get().clipboard(LinuxClipboardKind::Primary).text())), None)
    }
    pub fn read_clipboard_text(_owner: isize) -> Result<Option<String>, CaptureError> {
        read(Clipboard::get_text)
    }
}
