//! Global hotkey strings: parsing, validation and the one canonical spelling ("Ctrl+Alt+K").
//!
//! The settings page validates the same rules in TypeScript (src/lib/hotkeys.ts) for instant feedback; this is the
//! authoritative check before anything is registered with the OS.

use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

/// Longest string worth parsing ("Ctrl+Alt+Shift+Win+F24" is 22 characters).
const MAX_LEN: usize = 40;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Key {
    Letter(char),
    Digit(u8),
    F(u8),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Hotkey {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub win: bool,
    pub key: Key,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HotkeyError {
    Empty,
    TooLong,
    UnknownPart(String),
    NoKey,
    TwoKeys,
    RepeatedModifier,
    /// Letters and digits need two modifiers (Ctrl+K alone is a common in-app shortcut); F-keys need one.
    TooFewModifiers,
}

impl std::fmt::Display for HotkeyError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Empty => write!(f, "no keys were given"),
            Self::TooLong => write!(f, "the shortcut is too long"),
            Self::UnknownPart(p) => write!(f, "\"{p}\" is not a key yuyomi can use"),
            Self::NoKey => write!(f, "add a letter, number or F-key"),
            Self::TwoKeys => write!(f, "use only one letter, number or F-key"),
            Self::RepeatedModifier => write!(f, "a modifier is listed twice"),
            Self::TooFewModifiers => write!(f, "use at least two of Ctrl, Alt, Shift and Win with a letter or number"),
        }
    }
}

fn parse_key(part: &str) -> Option<Key> {
    let up = part.to_ascii_uppercase();
    let mut chars = up.chars();
    match (chars.next(), chars.next()) {
        (Some(c), None) if c.is_ascii_uppercase() => return Some(Key::Letter(c)),
        (Some(c), None) if c.is_ascii_digit() => return Some(Key::Digit(c as u8 - b'0')),
        _ => {}
    }
    let n: u8 = up.strip_prefix('F')?.parse().ok()?;
    (1..=24).contains(&n).then_some(Key::F(n))
}

/// Parses "ctrl + alt + k", "Control+Alt+K", "Alt+Shift+F9"…; case and spaces around "+" don't matter.
pub fn parse(input: &str) -> Result<Hotkey, HotkeyError> {
    let s = input.trim();
    if s.is_empty() {
        return Err(HotkeyError::Empty);
    }
    if s.len() > MAX_LEN {
        return Err(HotkeyError::TooLong);
    }
    let (mut ctrl, mut alt, mut shift, mut win) = (false, false, false, false);
    let mut key = None;
    for part in s.split('+').map(str::trim) {
        let flag = match part.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => Some(&mut ctrl),
            "alt" => Some(&mut alt),
            "shift" => Some(&mut shift),
            "win" | "super" | "meta" => Some(&mut win),
            _ => None,
        };
        if let Some(flag) = flag {
            if *flag {
                return Err(HotkeyError::RepeatedModifier);
            }
            *flag = true;
            continue;
        }
        let k = parse_key(part).ok_or_else(|| HotkeyError::UnknownPart(part.chars().take(12).collect()))?;
        if key.replace(k).is_some() {
            return Err(HotkeyError::TwoKeys);
        }
    }
    let key = key.ok_or(HotkeyError::NoKey)?;
    let mods = [ctrl, alt, shift, win].iter().filter(|&&m| m).count();
    let needed = if matches!(key, Key::F(_)) { 1 } else { 2 };
    // Shift alone with a letter would type a capital letter in every app.
    if mods < needed || (mods == 1 && shift) {
        return Err(HotkeyError::TooFewModifiers);
    }
    Ok(Hotkey { ctrl, alt, shift, win, key })
}

impl Hotkey {
    /// "Ctrl+Alt+Shift+Win+K": modifiers in a fixed order, so equal shortcuts compare equal as strings.
    /// (The settings page stores this spelling; see canonicalHotkey in src/lib/hotkeys.ts.)
    #[cfg(test)]
    pub fn canonical(&self) -> String {
        let mut parts: Vec<String> = Vec::with_capacity(5);
        for (on, name) in [(self.ctrl, "Ctrl"), (self.alt, "Alt"), (self.shift, "Shift"), (self.win, "Win")] {
            if on {
                parts.push(name.to_string());
            }
        }
        parts.push(match self.key {
            Key::Letter(c) => c.to_string(),
            Key::Digit(d) => d.to_string(),
            Key::F(n) => format!("F{n}"),
        });
        parts.join("+")
    }

    pub fn to_shortcut(self) -> Shortcut {
        let mut mods = Modifiers::empty();
        if self.ctrl {
            mods |= Modifiers::CONTROL;
        }
        if self.alt {
            mods |= Modifiers::ALT;
        }
        if self.shift {
            mods |= Modifiers::SHIFT;
        }
        if self.win {
            mods |= Modifiers::SUPER;
        }
        Shortcut::new(Some(mods), code_of(self.key))
    }
}

fn code_of(key: Key) -> Code {
    const LETTERS: [Code; 26] = [
        Code::KeyA, Code::KeyB, Code::KeyC, Code::KeyD, Code::KeyE, Code::KeyF, Code::KeyG, Code::KeyH, Code::KeyI,
        Code::KeyJ, Code::KeyK, Code::KeyL, Code::KeyM, Code::KeyN, Code::KeyO, Code::KeyP, Code::KeyQ, Code::KeyR,
        Code::KeyS, Code::KeyT, Code::KeyU, Code::KeyV, Code::KeyW, Code::KeyX, Code::KeyY, Code::KeyZ,
    ];
    const DIGITS: [Code; 10] = [
        Code::Digit0, Code::Digit1, Code::Digit2, Code::Digit3, Code::Digit4,
        Code::Digit5, Code::Digit6, Code::Digit7, Code::Digit8, Code::Digit9,
    ];
    const FKEYS: [Code; 24] = [
        Code::F1, Code::F2, Code::F3, Code::F4, Code::F5, Code::F6, Code::F7, Code::F8, Code::F9, Code::F10, Code::F11,
        Code::F12, Code::F13, Code::F14, Code::F15, Code::F16, Code::F17, Code::F18, Code::F19, Code::F20, Code::F21,
        Code::F22, Code::F23, Code::F24,
    ];
    match key {
        Key::Letter(c) => LETTERS[(c as u8 - b'A') as usize],
        Key::Digit(d) => DIGITS[d as usize],
        Key::F(n) => FKEYS[(n - 1) as usize],
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_canonicalizes_the_defaults() {
        assert_eq!(parse("Ctrl+Alt+K").unwrap().canonical(), "Ctrl+Alt+K");
        assert_eq!(parse("ctrl + alt + l").unwrap().canonical(), "Ctrl+Alt+L");
        assert_eq!(parse("Alt+Control+k").unwrap().canonical(), "Ctrl+Alt+K");
    }

    #[test]
    fn orders_every_modifier_the_same_way() {
        assert_eq!(parse("win+shift+alt+ctrl+7").unwrap().canonical(), "Ctrl+Alt+Shift+Win+7");
        assert_eq!(parse("Super+Shift+F12").unwrap().canonical(), "Shift+Win+F12");
    }

    #[test]
    fn function_keys_need_only_one_modifier() {
        assert_eq!(parse("Ctrl+F9").unwrap().key, Key::F(9));
        assert_eq!(parse("Alt+F24").unwrap().key, Key::F(24));
        assert_eq!(parse("F9"), Err(HotkeyError::TooFewModifiers));
        assert_eq!(parse("Shift+F9"), Err(HotkeyError::TooFewModifiers));
    }

    #[test]
    fn letters_and_digits_need_two_modifiers() {
        assert_eq!(parse("Ctrl+K"), Err(HotkeyError::TooFewModifiers));
        assert_eq!(parse("Shift+K"), Err(HotkeyError::TooFewModifiers));
        assert_eq!(parse("K"), Err(HotkeyError::TooFewModifiers));
        assert!(parse("Alt+Shift+K").is_ok());
        assert!(parse("Ctrl+Shift+1").is_ok());
    }

    #[test]
    fn rejects_malformed_input() {
        assert_eq!(parse(""), Err(HotkeyError::Empty));
        assert_eq!(parse("   "), Err(HotkeyError::Empty));
        assert_eq!(parse("Ctrl+Alt"), Err(HotkeyError::NoKey));
        assert_eq!(parse("Ctrl+Alt+K+L"), Err(HotkeyError::TwoKeys));
        assert_eq!(parse("Ctrl+Ctrl+K"), Err(HotkeyError::RepeatedModifier));
        assert_eq!(parse("Ctrl+Alt+F25"), Err(HotkeyError::UnknownPart("F25".into())));
        assert_eq!(parse("Ctrl+Alt+Space"), Err(HotkeyError::UnknownPart("Space".into())));
        assert_eq!(parse("Ctrl+Alt+"), Err(HotkeyError::UnknownPart("".into())));
        assert_eq!(parse("Ctrl+Alt+あ"), Err(HotkeyError::UnknownPart("あ".into())));
        assert_eq!(parse(&"Ctrl+".repeat(20)), Err(HotkeyError::TooLong));
    }

    #[test]
    fn builds_the_matching_os_shortcut() {
        let s = parse("Ctrl+Alt+K").unwrap().to_shortcut();
        assert_eq!(s, Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyK));
        let s = parse("Shift+Win+F1").unwrap().to_shortcut();
        assert_eq!(s, Shortcut::new(Some(Modifiers::SHIFT | Modifiers::SUPER), Code::F1));
        let s = parse("Ctrl+Alt+0").unwrap().to_shortcut();
        assert_eq!(s, Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::Digit0));
    }
}
