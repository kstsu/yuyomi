//! The decisions behind look-up's simulated copy, kept apart from the Win32 calls in platform.rs so they can be
//! tested on their own: which windows get no keys at all, which keys are sent, how long the copy may take, how
//! much of the clipboard is held in memory, and how often putting it back is tried.

use super::platform::{CaptureError, Captured};
use std::time::Duration;

/// How long the copy may take before look-up reports that nothing was selected.
pub const COPY_TIMEOUT: Duration = Duration::from_millis(600);
/// How much longer the clipboard snapshot is kept after COPY_TIMEOUT. Some apps commit the copy late (Remote
/// Desktop and VM windows, busy browser tabs, Electron apps under load); without the snapshot that late copy
/// would replace the user's clipboard for good.
pub const LATE_GRACE: Duration = Duration::from_secs(3);
/// Most the clipboard snapshot may hold. Above it the look-up is refused instead of risking the user's data.
/// Kept small: the snapshot is taken on every look-up, and kotoba must stay light on memory.
pub const SNAPSHOT_CAP: usize = 8 * 1024 * 1024;
const _: () = assert!(SNAPSHOT_CAP <= 8 * 1024 * 1024, "the clipboard snapshot must stay small");

/// Where a look-up stands after sending the copy.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CopyWait {
    /// The clipboard changed: read it, then put the snapshot back.
    Copied,
    /// Nothing yet; keep polling.
    Waiting,
    /// Too late to wait for: report "nothing selected", but keep the snapshot and keep watching.
    Late,
    /// The grace period is over: drop the snapshot.
    GiveUp,
}

pub fn copy_wait(changed: bool, elapsed: Duration) -> CopyWait {
    if changed {
        CopyWait::Copied
    } else if elapsed < COPY_TIMEOUT {
        CopyWait::Waiting
    } else if elapsed < COPY_TIMEOUT + LATE_GRACE {
        CopyWait::Late
    } else {
        CopyWait::GiveUp
    }
}

/// Window classes of terminal hosts: conhost (Command Prompt, PowerShell), Windows Terminal, mintty (Git Bash,
/// MSYS2, Cygwin), ConEmu and Cmder, PuTTY and KiTTY, WezTerm. In a terminal Ctrl+C with nothing selected stops
/// the running program, so look-up sends no keys there.
const TERMINAL_CLASSES: &[&str] = &[
    "ConsoleWindowClass",
    "CASCADIA_HOSTING_WINDOW_CLASS",
    "PseudoConsoleWindow",
    "mintty",
    "VirtualConsoleClass",
    "PuTTY",
    "KiTTY",
    "org.wezfurlong.wezterm",
];

/// Window class names are case-insensitive in Windows.
pub fn is_terminal_class(class: &str) -> bool {
    TERMINAL_CLASSES.iter().any(|t| t.eq_ignore_ascii_case(class))
}

/// Virtual-key codes (winuser.h), here so the key sequence can be tested on any platform.
pub mod vk {
    pub const SHIFT: u16 = 0x10;
    pub const CONTROL: u16 = 0x11;
    pub const MENU: u16 = 0x12;
    pub const LWIN: u16 = 0x5B;
    pub const RWIN: u16 = 0x5C;
    pub const C: u16 = 0x43;
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Key {
    pub vk: u16,
    pub up: bool,
}

const fn down(vk: u16) -> Key {
    Key { vk, up: false }
}

const fn up(vk: u16) -> Key {
    Key { vk, up: true }
}

/// The modifiers of the user's hotkey that are lifted before the copy (Ctrl+Alt+C is not "copy").
pub const LIFTED: [u16; 4] = [vk::MENU, vk::SHIFT, vk::LWIN, vk::RWIN];

/// The key events of the simulated copy, given which of LIFTED are still held. Ctrl goes down first, so lifting
/// Alt or Win can't open a menu or Start. It is pressed again right before C and lifted right after, whatever the
/// user's hand does meanwhile: if Ctrl were let go during the gaps between events, a plain "c" would be typed over
/// the selection. A second Ctrl down while it is held is harmless.
pub fn copy_keys(held: impl Fn(u16) -> bool) -> Vec<Key> {
    let mut keys = vec![down(vk::CONTROL)];
    keys.extend(LIFTED.into_iter().filter(|&k| held(k)).map(up));
    keys.extend([down(vk::CONTROL), down(vk::C), up(vk::C), up(vk::CONTROL)]);
    keys
}

/// Counts the bytes of the clipboard snapshot against SNAPSHOT_CAP.
#[derive(Debug, Default)]
pub struct SnapshotBudget {
    taken: usize,
}

impl SnapshotBudget {
    /// Most bytes worth reading for the next format: one past what is left, so an oversized format shows up as
    /// too large without ever copying more than the cap.
    pub fn read_limit(&self) -> usize {
        SNAPSHOT_CAP - self.taken + 1
    }

    /// Counts `len` bytes in; false when the snapshot would go over the cap.
    pub fn take(&mut self, len: usize) -> bool {
        if len > SNAPSHOT_CAP - self.taken {
            return false;
        }
        self.taken += len;
        true
    }
}

/// Clipboard format numbers (winuser.h), here so `restorable` can be tested on any platform.
mod cf {
    pub const TEXT: u32 = 1;
    pub const BITMAP: u32 = 2;
    pub const METAFILEPICT: u32 = 3;
    pub const OEMTEXT: u32 = 7;
    pub const PALETTE: u32 = 9;
    pub const ENHMETAFILE: u32 = 14;
    pub const OWNERDISPLAY: u32 = 0x80;
    pub const DSPTEXT: u32 = 0x81;
    pub const DSPBITMAP: u32 = 0x82;
    pub const DSPMETAFILEPICT: u32 = 0x83;
    pub const DSPENHMETAFILE: u32 = 0x8E;
}

/// Formats whose data is a plain memory block we can copy and put back. GDI handles (bitmaps, metafiles,
/// palettes), owner-display and private formats are skipped; CF_TEXT/CF_OEMTEXT are rebuilt by Windows from
/// CF_UNICODETEXT, and CF_BITMAP from CF_DIB.
pub fn restorable(format: u32) -> bool {
    let skip = [
        cf::TEXT, cf::OEMTEXT, cf::BITMAP, cf::METAFILEPICT, cf::PALETTE, cf::ENHMETAFILE, cf::OWNERDISPLAY, cf::DSPTEXT,
        cf::DSPBITMAP, cf::DSPMETAFILEPICT, cf::DSPENHMETAFILE,
    ];
    !skip.contains(&format) && !(0x0200..=0x03FF).contains(&format)
}

/// Poll interval while waiting for the copy, and the time the source app gets to write its other formats.
pub const COPY_POLL: Duration = Duration::from_millis(10);
pub const SETTLE: Duration = Duration::from_millis(40);
/// Poll interval while watching for a late copy, after look-up has shown its result.
const LATE_POLL: Duration = Duration::from_millis(25);

/// What the copy wait needs from the clipboard and the clock, so the wait can be tested with a fake.
pub trait CopyPort {
    /// What was saved from the user's clipboard, to put back.
    type Saved;
    /// Keeps a newer look-up from starting while held.
    type Turn;
    /// The clipboard's change counter.
    fn sequence(&self) -> u32;
    /// Time since the copy keys were sent.
    fn elapsed(&self) -> Duration;
    fn pause(&self, d: Duration);
    /// The text on the clipboard now.
    fn read_text(&self) -> Result<Option<String>, CaptureError>;
    /// Puts the saved clipboard back, with retries. False when it was not fully put back.
    fn restore(&self, saved: Self::Saved) -> bool;
    /// None when a newer look-up has taken over, whose own snapshot now protects the clipboard. Otherwise a turn:
    /// while it is held no newer look-up can start, so the two never touch the clipboard at the same time.
    fn take_turn(&self) -> Option<Self::Turn>;
}

/// Reads the copied text, then puts the user's clipboard back.
pub fn finish_copy<P: CopyPort>(port: &P, saved: P::Saved) -> Captured {
    // The source app may still be writing its other formats.
    port.pause(SETTLE);
    let text = port.read_text();
    let restored = port.restore(saved);
    if !restored {
        eprintln!("look-up: the clipboard could not be restored");
    }
    Captured { text, from_terminal: false, restore_failed: !restored }
}

/// Which part of the wait a look-up is in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CopyPhase {
    /// Right after the copy keys: stops at COPY_TIMEOUT, so look-up can report that nothing was selected.
    Waiting,
    /// After look-up has shown its result: watches for a late copy until the grace period ends, unless a newer
    /// look-up takes over.
    Grace,
}

/// How waiting for the copy ended.
#[derive(Debug, PartialEq, Eq)]
pub enum CopyOutcome<S> {
    /// The clipboard changed: its text was read and the user's clipboard put back (or not: see `restore_failed`).
    Done(Captured),
    /// No copy before the phase ended, or a newer look-up took over. The snapshot is handed back: after Waiting it
    /// is kept for a late copy, after Grace it is dropped.
    NoCopy(S),
}

/// Polls until the clipboard's counter moves off `before`, or the phase is over. In Grace each check, and the read and
/// restore after it, runs inside a turn from `take_turn`.
pub fn await_copy<P: CopyPort>(port: &P, before: u32, saved: P::Saved, phase: CopyPhase) -> CopyOutcome<P::Saved> {
    loop {
        let _turn = match phase {
            CopyPhase::Waiting => None,
            CopyPhase::Grace => {
                port.pause(LATE_POLL);
                let Some(turn) = port.take_turn() else { return CopyOutcome::NoCopy(saved) };
                Some(turn)
            }
        };
        match (copy_wait(port.sequence() != before, port.elapsed()), phase) {
            (CopyWait::Copied, _) => return CopyOutcome::Done(finish_copy(port, saved)),
            (CopyWait::Waiting, CopyPhase::Waiting) => port.pause(COPY_POLL),
            (CopyWait::Waiting | CopyWait::Late, CopyPhase::Grace) => {}
            (CopyWait::Late | CopyWait::GiveUp, CopyPhase::Waiting) | (CopyWait::GiveUp, CopyPhase::Grace) => {
                return CopyOutcome::NoCopy(saved)
            }
        }
    }
}

/// Tries `attempt` up to `tries` times. A failed attempt hands its input back, so it can be passed to the next
/// one; `pause` runs between attempts. Gives the last input back when every attempt failed.
pub fn retry<T, R>(tries: u32, mut input: T, mut attempt: impl FnMut(T) -> Result<R, T>, mut pause: impl FnMut()) -> Result<R, T> {
    for n in 0..tries {
        if n > 0 {
            pause();
        }
        match attempt(input) {
            Ok(r) => return Ok(r),
            Err(back) => input = back,
        }
    }
    Err(input)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::{Cell, RefCell};
    use std::rc::Rc;

    const MS: fn(u64) -> Duration = Duration::from_millis;

    #[test]
    fn a_change_counts_as_the_copy_at_any_time() {
        assert_eq!(copy_wait(true, MS(0)), CopyWait::Copied);
        assert_eq!(copy_wait(true, MS(2000)), CopyWait::Copied);
    }

    #[test]
    fn keeps_the_snapshot_through_the_grace_period_after_the_timeout() {
        assert_eq!(copy_wait(false, MS(599)), CopyWait::Waiting);
        assert_eq!(copy_wait(false, MS(600)), CopyWait::Late);
        assert_eq!(copy_wait(false, COPY_TIMEOUT + LATE_GRACE - MS(1)), CopyWait::Late);
        assert_eq!(copy_wait(false, COPY_TIMEOUT + LATE_GRACE), CopyWait::GiveUp);
    }

    #[test]
    fn recognizes_terminal_windows() {
        for class in ["ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS", "mintty", "VirtualConsoleClass", "PuTTY", "consolewindowclass"] {
            assert!(is_terminal_class(class), "{class}");
        }
    }

    #[test]
    fn ordinary_windows_are_not_terminals() {
        for class in ["Chrome_WidgetWin_1", "Notepad", "MozillaWindowClass", "OpusApp", "", "ConsoleWindowClassX"] {
            assert!(!is_terminal_class(class), "{class}");
        }
    }

    #[test]
    fn c_is_always_sent_between_a_ctrl_down_and_a_ctrl_up() {
        for held in [&[][..], &[vk::MENU][..], &[vk::MENU, vk::SHIFT, vk::LWIN][..]] {
            let keys = copy_keys(|k| held.contains(&k));
            let c = keys.iter().position(|&k| k == down(vk::C)).unwrap();
            assert_eq!(keys[c - 1], down(vk::CONTROL), "held {held:?}");
            assert_eq!(&keys[c + 1..], &[up(vk::C), up(vk::CONTROL)], "held {held:?}");
        }
    }

    #[test]
    fn held_modifiers_are_lifted_after_ctrl_goes_down() {
        let keys = copy_keys(|k| k == vk::MENU || k == vk::RWIN);
        assert_eq!(&keys[..3], &[down(vk::CONTROL), up(vk::MENU), up(vk::RWIN)]);
        assert!(!keys.contains(&up(vk::SHIFT)));
    }

    #[test]
    fn the_snapshot_budget_stops_at_the_cap() {
        let mut b = SnapshotBudget::default();
        assert_eq!(b.read_limit(), SNAPSHOT_CAP + 1);
        assert!(b.take(SNAPSHOT_CAP - 10));
        assert_eq!(b.read_limit(), 11);
        assert!(!b.take(11));
        assert!(b.take(10));
        assert!(!b.take(1));
    }

    #[test]
    fn retry_stops_at_the_first_success() {
        let (mut calls, mut pauses) = (0, 0);
        let r = retry(4, 7, |v| { calls += 1; if calls == 2 { Ok(v * 2) } else { Err(v) } }, || pauses += 1);
        assert_eq!(r, Ok(14));
        assert_eq!((calls, pauses), (2, 1));
    }

    #[test]
    fn retry_gives_the_input_back_after_the_last_try() {
        let (mut calls, mut pauses) = (0, 0);
        let r: Result<(), _> = retry(3, "data", |v| { calls += 1; Err(v) }, || pauses += 1);
        assert_eq!(r, Err("data"));
        assert_eq!((calls, pauses), (3, 2));
    }

    #[test]
    fn plain_memory_formats_are_restorable() {
        // CF_UNICODETEXT, CF_DIB, CF_DIBV5, CF_HDROP, CF_LOCALE, and a registered format (HTML, RTF).
        for format in [13, 8, 17, 15, 16, 0xC0A1] {
            assert!(restorable(format), "{format}");
        }
    }

    #[test]
    fn gdi_handle_and_rebuilt_formats_are_not_restorable() {
        for (name, format) in [
            ("CF_TEXT", 1), ("CF_BITMAP", 2), ("CF_METAFILEPICT", 3), ("CF_OEMTEXT", 7), ("CF_PALETTE", 9),
            ("CF_ENHMETAFILE", 14), ("CF_OWNERDISPLAY", 0x80), ("CF_DSPTEXT", 0x81), ("CF_DSPBITMAP", 0x82),
            ("CF_DSPMETAFILEPICT", 0x83), ("CF_DSPENHMETAFILE", 0x8E),
        ] {
            assert!(!restorable(format), "{name}");
        }
    }

    #[test]
    fn the_private_format_range_is_skipped_at_both_edges() {
        assert!(restorable(0x01FF));
        assert!(!restorable(0x0200));
        assert!(!restorable(0x03FF));
        assert!(restorable(0x0400));
    }

    #[cfg(windows)]
    #[test]
    fn the_format_numbers_match_windows() {
        use windows_sys::Win32::System::Ole::*;
        let pairs = [
            (cf::TEXT, CF_TEXT), (cf::BITMAP, CF_BITMAP), (cf::METAFILEPICT, CF_METAFILEPICT), (cf::OEMTEXT, CF_OEMTEXT),
            (cf::PALETTE, CF_PALETTE), (cf::ENHMETAFILE, CF_ENHMETAFILE), (cf::OWNERDISPLAY, CF_OWNERDISPLAY),
            (cf::DSPTEXT, CF_DSPTEXT), (cf::DSPBITMAP, CF_DSPBITMAP), (cf::DSPMETAFILEPICT, CF_DSPMETAFILEPICT),
            (cf::DSPENHMETAFILE, CF_DSPENHMETAFILE),
        ];
        for (ours, theirs) in pairs {
            assert_eq!(ours, u32::from(theirs));
        }
    }

    /// A clipboard whose clock only moves when the code under test pauses.
    struct Fake {
        now: Cell<Duration>,
        /// The copy lands once this much time has passed (None: never).
        copy_at: Option<Duration>,
        text: Result<Option<String>, CaptureError>,
        restore_ok: bool,
        /// A newer look-up has taken over.
        superseded: bool,
        reads: Cell<u32>,
        restored: RefCell<Vec<&'static str>>,
        /// True while a turn is held; each clipboard read and restore records it.
        turn_held: Rc<Cell<bool>>,
        held_during: RefCell<Vec<(&'static str, bool)>>,
    }

    /// Releases the fake's turn when dropped, as the real `CAPTURES` guard unlocks.
    struct HeldTurn(Rc<Cell<bool>>);
    impl Drop for HeldTurn {
        fn drop(&mut self) {
            self.0.set(false);
        }
    }

    impl Fake {
        fn new(copy_at: Option<Duration>) -> Self {
            Self {
                now: Cell::new(Duration::ZERO),
                copy_at,
                text: Ok(Some("食べる".into())),
                restore_ok: true,
                superseded: false,
                reads: Cell::new(0),
                restored: RefCell::default(),
                turn_held: Rc::default(),
                held_during: RefCell::default(),
            }
        }
        /// At the start of the grace period, when look-up has just reported a time-out.
        fn in_grace(copy_at: Option<Duration>) -> Self {
            let port = Self::new(copy_at);
            port.now.set(COPY_TIMEOUT);
            port
        }
        fn copied(&self) -> bool {
            self.copy_at.is_some_and(|t| self.now.get() >= t)
        }
    }

    impl CopyPort for Fake {
        type Saved = &'static str;
        type Turn = HeldTurn;
        fn sequence(&self) -> u32 {
            u32::from(self.copied())
        }
        fn elapsed(&self) -> Duration {
            self.now.get()
        }
        fn pause(&self, d: Duration) {
            self.now.set(self.now.get() + d);
        }
        fn read_text(&self) -> Result<Option<String>, CaptureError> {
            self.reads.set(self.reads.get() + 1);
            self.held_during.borrow_mut().push(("read", self.turn_held.get()));
            if self.copied() { self.text.clone() } else { Ok(None) }
        }
        fn restore(&self, saved: &'static str) -> bool {
            self.restored.borrow_mut().push(saved);
            self.held_during.borrow_mut().push(("restore", self.turn_held.get()));
            self.restore_ok
        }
        fn take_turn(&self) -> Option<HeldTurn> {
            if self.superseded {
                return None;
            }
            self.turn_held.set(true);
            Some(HeldTurn(Rc::clone(&self.turn_held)))
        }
    }

    #[test]
    fn a_copy_that_lands_in_time_is_read_and_the_clipboard_put_back() {
        let port = Fake::new(Some(MS(100)));
        let out = await_copy(&port, 0, "mine", CopyPhase::Waiting);
        assert_eq!(out, CopyOutcome::Done(Captured::plain(Ok(Some("食べる".into())))));
        assert_eq!(*port.restored.borrow(), ["mine"]);
    }

    #[test]
    fn a_copy_arriving_just_before_the_timeout_still_counts() {
        let port = Fake::new(Some(MS(590)));
        assert!(matches!(await_copy(&port, 0, "mine", CopyPhase::Waiting), CopyOutcome::Done(_)));
    }

    #[test]
    fn no_copy_times_out_with_the_snapshot_kept_and_the_clipboard_untouched() {
        let port = Fake::new(None);
        assert_eq!(await_copy(&port, 0, "mine", CopyPhase::Waiting), CopyOutcome::NoCopy("mine"));
        assert!(port.restored.borrow().is_empty());
        assert!(port.elapsed() >= COPY_TIMEOUT);
        assert!(port.elapsed() < COPY_TIMEOUT + COPY_POLL);
    }

    #[test]
    fn a_failed_restore_is_reported_with_the_text_still_returned() {
        let mut port = Fake::new(Some(MS(0)));
        port.restore_ok = false;
        let CopyOutcome::Done(c) = await_copy(&port, 0, "mine", CopyPhase::Waiting) else { panic!("expected a copy") };
        assert!(c.restore_failed);
        assert_eq!(c.text, Ok(Some("食べる".into())));
    }

    #[test]
    fn a_read_error_is_returned_and_the_clipboard_is_still_put_back() {
        let mut port = Fake::new(Some(MS(0)));
        port.text = Err(CaptureError::Busy);
        let CopyOutcome::Done(c) = await_copy(&port, 0, "mine", CopyPhase::Waiting) else { panic!("expected a copy") };
        assert_eq!(c.text, Err(CaptureError::Busy));
        assert!(!c.restore_failed);
        assert_eq!(*port.restored.borrow(), ["mine"]);
    }

    #[test]
    fn a_copy_landing_in_the_grace_period_is_read_and_the_clipboard_put_back() {
        let port = Fake::in_grace(Some(COPY_TIMEOUT + MS(1000)));
        let out = await_copy(&port, 0, "mine", CopyPhase::Grace);
        assert_eq!(out, CopyOutcome::Done(Captured::plain(Ok(Some("食べる".into())))));
        assert_eq!(*port.restored.borrow(), ["mine"]);
        // The turn covers the read and the restore, so a newer look-up cannot snapshot a half-restored clipboard.
        assert_eq!(*port.held_during.borrow(), [("read", true), ("restore", true)]);
        assert!(!port.turn_held.get(), "the turn is released once the copy is finished");
    }

    #[test]
    fn a_superseded_grace_period_gives_up_without_touching_the_clipboard() {
        let mut port = Fake::in_grace(Some(COPY_TIMEOUT + LATE_POLL));
        port.superseded = true;
        assert_eq!(await_copy(&port, 0, "mine", CopyPhase::Grace), CopyOutcome::NoCopy("mine"));
        assert_eq!(port.reads.get(), 0);
        assert!(port.restored.borrow().is_empty());
    }

    #[test]
    fn no_copy_by_the_end_of_the_grace_period_gives_up_with_the_clipboard_untouched() {
        let port = Fake::in_grace(None);
        assert_eq!(await_copy(&port, 0, "mine", CopyPhase::Grace), CopyOutcome::NoCopy("mine"));
        assert_eq!(port.reads.get(), 0);
        assert!(port.restored.borrow().is_empty());
        assert!(port.elapsed() >= COPY_TIMEOUT + LATE_GRACE);
        assert!(port.elapsed() < COPY_TIMEOUT + LATE_GRACE + LATE_POLL);
    }
}
