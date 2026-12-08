//! The decisions behind look-up's simulated copy, kept apart from the Win32 calls in platform.rs so they can be
//! tested on their own: which windows get no keys at all, which keys are sent, how long the copy may take, how
//! much of the clipboard is held in memory, and how often putting it back is tried.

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
}
