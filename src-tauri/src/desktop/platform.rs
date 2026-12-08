//! Operating-system pieces of the desktop features: the local clock, idle time, Windows' "busy" state, the
//! clipboard and the simulated copy used by look-up. Windows only; other platforms get inert fallbacks so the crate
//! still builds.
//!
//! Privacy: clipboard contents are only touched when the user presses the look-up hotkey (or picks "Look up
//! clipboard" in the tray). They are held in memory just long enough to put them back, and never logged.

use super::nudge::Presence;

pub struct LocalNow {
    /// "YYYY-MM-DD", the same day key the webview uses (src/lib/dates.ts).
    pub day: String,
    pub minute_of_day: u32,
}

/// Why a look-up could not read the selection. The messages never include clipboard contents.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CaptureError {
    /// Another app kept the clipboard open.
    Busy,
    /// The clipboard holds more than SNAPSHOT_CAP bytes; kotoba leaves it alone rather than lose it.
    TooLarge,
    /// The clipboard holds only data kotoba can't copy back (e.g. GDI objects); left alone.
    Unrestorable,
    /// Not on Windows.
    #[cfg_attr(windows, allow(dead_code))]
    Unsupported,
}

#[cfg(windows)]
pub use win::{capture_selection, idle_secs, local_now, presence, read_clipboard_text};

#[cfg(not(windows))]
pub use other::{capture_selection, idle_secs, local_now, presence, read_clipboard_text};

#[cfg(windows)]
mod win {
    use super::{CaptureError, LocalNow, Presence};
    use crate::desktop::selection::MAX_READ_UNITS;
    use std::ffi::c_void;
    use std::time::{Duration, Instant};
    use windows_sys::Win32::Foundation::{GlobalFree, HWND, SYSTEMTIME};
    use windows_sys::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, EnumClipboardFormats, GetClipboardData, GetClipboardSequenceNumber,
        IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};
    use windows_sys::Win32::System::Ole::{
        CF_BITMAP, CF_DSPBITMAP, CF_DSPENHMETAFILE, CF_DSPMETAFILEPICT, CF_DSPTEXT, CF_ENHMETAFILE, CF_METAFILEPICT,
        CF_OEMTEXT, CF_OWNERDISPLAY, CF_PALETTE, CF_TEXT, CF_UNICODETEXT,
    };
    use windows_sys::Win32::System::SystemInformation::{GetLocalTime, GetTickCount};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, GetLastInputInfo, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
        LASTINPUTINFO, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
    };
    use windows_sys::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_ACCEPTS_NOTIFICATIONS, QUNS_NOT_PRESENT};

    /// Most the clipboard snapshot may hold. Above it the look-up is refused instead of risking the user's data.
    const SNAPSHOT_CAP: usize = 32 * 1024 * 1024;
    const VK_C: u16 = 0x43;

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

    /// Formats whose data is a plain memory block we can copy and put back. GDI handles (bitmaps, metafiles,
    /// palettes), owner-display and private formats are skipped; CF_TEXT/CF_OEMTEXT are rebuilt by Windows from
    /// CF_UNICODETEXT, and CF_BITMAP from CF_DIB.
    fn restorable(format: u32) -> bool {
        let skip = [
            CF_TEXT, CF_OEMTEXT, CF_BITMAP, CF_METAFILEPICT, CF_PALETTE, CF_ENHMETAFILE, CF_OWNERDISPLAY, CF_DSPTEXT,
            CF_DSPBITMAP, CF_DSPMETAFILEPICT, CF_DSPENHMETAFILE,
        ];
        !skip.iter().any(|&f| u32::from(f) == format) && !(0x0200..=0x03FF).contains(&format)
    }

    /// Everything we can put back, in the clipboard's own order.
    fn snapshot(owner: HWND) -> Result<Vec<(u32, Vec<u8>)>, CaptureError> {
        let _open = Clipboard::open(owner).ok_or(CaptureError::Busy)?;
        let mut items = Vec::new();
        let (mut format, mut total, mut listed) = (0u32, 0usize, false);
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
            if let Some(bytes) = read_global(handle, SNAPSHOT_CAP + 1) {
                total += bytes.len();
                if total > SNAPSHOT_CAP {
                    return Err(CaptureError::TooLarge);
                }
                items.push((format, bytes));
            }
        }
        if listed && items.is_empty() {
            return Err(CaptureError::Unrestorable);
        }
        Ok(items)
    }

    fn restore(owner: HWND, items: &[(u32, Vec<u8>)]) -> Result<(), CaptureError> {
        let _open = Clipboard::open(owner).ok_or(CaptureError::Busy)?;
        // SAFETY: the clipboard is open; EmptyClipboard makes us the owner so SetClipboardData is allowed.
        unsafe { EmptyClipboard() };
        for (format, bytes) in items {
            set_bytes(*format, bytes);
        }
        if !items.is_empty() {
            // The original item is already in Windows' clipboard history; don't add it a second time.
            for name in ["CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"] {
                let w = wide(name);
                let f = unsafe { RegisterClipboardFormatW(w.as_ptr()) };
                if f != 0 && unsafe { IsClipboardFormatAvailable(f) } == 0 {
                    set_bytes(f, &0u32.to_le_bytes());
                }
            }
        }
        Ok(())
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

    /// Sends Ctrl+C to the focused app. The user's hotkey modifiers are probably still held (Ctrl+Alt+L), and
    /// Ctrl+Alt+C is not "copy", so we first wait briefly for them to be released and then lift any still held.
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
        if [VK_MENU, VK_LWIN, VK_RWIN].into_iter().any(key_down) {
            send_one(key(VK_MASK, false));
            send_one(key(VK_MASK, true));
        }
    }

    fn send_copy() {
        const MODS: [u16; 4] = [VK_MENU, VK_SHIFT, VK_LWIN, VK_RWIN];
        let start = Instant::now();
        while start.elapsed() < Duration::from_millis(600) && (MODS.iter().any(|&k| key_down(k)) || key_down(VK_CONTROL)) {
            std::thread::sleep(Duration::from_millis(10));
        }
        let ctrl_held = key_down(VK_CONTROL);
        // One event at a time with a short pause: apps that read the live key state (WinUI apps such as the
        // Windows 11 Notepad, some browsers) miss Ctrl when the whole chord arrives in one batch.
        let send = send_one;
        // Ctrl goes down first, so lifting Alt or Win can't open a menu or the Start menu.
        if !ctrl_held {
            send(key(VK_CONTROL, false));
        }
        for k in MODS.into_iter().filter(|&k| key_down(k)) {
            send(key(k, true));
        }
        send(key(VK_C, false));
        send(key(VK_C, true));
        if !ctrl_held {
            send(key(VK_CONTROL, true));
        }
    }

    /// Copies the current selection of the focused app and returns its text, then restores the clipboard.
    /// Ok(None): nothing was selected (the clipboard did not change, so it was not touched).
    /// `owner` is kotoba's main window (an isize so it can cross threads); it owns the restored clipboard.
    pub fn capture_selection(owner: isize) -> Result<Option<String>, CaptureError> {
        let owner = owner as HWND;
        mask_menu_keys();
        let saved = snapshot(owner)?;
        let before = unsafe { GetClipboardSequenceNumber() };
        send_copy();
        let start = Instant::now();
        let mut changed = false;
        while start.elapsed() < Duration::from_millis(600) {
            if unsafe { GetClipboardSequenceNumber() } != before {
                changed = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        if !changed {
            return Ok(None);
        }
        // The source app may still be writing its other formats.
        std::thread::sleep(Duration::from_millis(40));
        let text = read_text(owner);
        if restore(owner, &saved).is_err() {
            eprintln!("look-up: the clipboard was busy and could not be restored");
        }
        text
    }

    /// The clipboard's current text, without changing it (tray: "Look up clipboard").
    pub fn read_clipboard_text(owner: isize) -> Result<Option<String>, CaptureError> {
        read_text(owner as HWND)
    }
}

#[cfg(not(windows))]
mod other {
    use super::{CaptureError, LocalNow, Presence};

    pub fn local_now() -> LocalNow {
        // UTC fallback: days since the epoch to a civil date (Howard Hinnant's algorithm).
        let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
        let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
        let z = days + 719_468;
        let era = z.div_euclid(146_097);
        let doe = z - era * 146_097;
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let d = doy - (153 * mp + 2) / 5 + 1;
        let m = if mp < 10 { mp + 3 } else { mp - 9 };
        let y = yoe + era * 400 + i64::from(m <= 2);
        LocalNow { day: format!("{y:04}-{m:02}-{d:02}"), minute_of_day: (rem / 60) as u32 }
    }
    pub fn idle_secs() -> u64 {
        0
    }
    pub fn presence() -> Presence {
        Presence::Available
    }
    pub fn capture_selection(_owner: isize) -> Result<Option<String>, CaptureError> {
        Err(CaptureError::Unsupported)
    }
    pub fn read_clipboard_text(_owner: isize) -> Result<Option<String>, CaptureError> {
        Err(CaptureError::Unsupported)
    }
}
