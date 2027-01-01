//! Turning raw clipboard text into a short, safe look-up query.
//!
//! The text comes from another app, so it is untrusted: only a short prefix is kept, control and invisible
//! formatting characters are removed, and nothing here is ever logged. The UI renders the result as plain text.

use serde::Serialize;

/// Longest query kept, in characters. A word or short phrase is what look-up is for.
pub const MAX_CHARS: usize = 64;
/// How much raw text is examined at most (UTF-16 units read from the clipboard).
#[cfg(windows)]
pub const MAX_READ_UNITS: usize = 2048;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    Ja,
    Ko,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Query {
    pub text: String,
    /// The selection was longer than MAX_CHARS and was cut.
    pub truncated: bool,
}

/// Zero-width and bidirectional formatting characters: invisible, and a classic way to disguise text.
fn is_invisible(c: char) -> bool {
    matches!(c, '\u{200B}'..='\u{200F}' | '\u{202A}'..='\u{202E}' | '\u{2060}'..='\u{2064}' | '\u{2066}'..='\u{2069}' | '\u{FEFF}' | '\u{00AD}')
}

/// Brackets, quotes and sentence punctuation that often come along with a selected word.
fn is_edge_punct(c: char) -> bool {
    matches!(
        c,
        '「' | '」' | '『' | '』' | '（' | '）' | '(' | ')' | '[' | ']' | '【' | '】' | '〈' | '〉' | '《' | '》' | '"' | '\''
            | '“' | '”' | '‘' | '’' | '.' | ',' | '!' | '?' | ':' | ';' | '。' | '、' | '！' | '？' | '：' | '；' | '…' | '・' | '～' | '~'
    )
}

/// Cleans a selection for look-up: invisible and control characters removed, whitespace collapsed, surrounding
/// punctuation trimmed, capped at MAX_CHARS. None when nothing usable is left.
pub fn sanitize(raw: &str) -> Option<Query> {
    let mut cleaned = String::new();
    let mut pending_space = false;
    let mut count = 0usize;
    let mut truncated = false;
    for c in raw.chars().filter(|&c| !is_invisible(c)) {
        if c.is_whitespace() || c.is_control() {
            pending_space = !cleaned.is_empty();
            continue;
        }
        if count == MAX_CHARS {
            truncated = true;
            break;
        }
        if pending_space {
            cleaned.push(' ');
            count += 1;
            pending_space = false;
            if count == MAX_CHARS {
                truncated = true;
                break;
            }
        }
        cleaned.push(c);
        count += 1;
    }
    let text = cleaned.trim_matches(|c: char| c == ' ' || is_edge_punct(c)).to_string();
    (!text.is_empty()).then_some(Query { text, truncated })
}

/// Which language a selection is written in, by script: hangul → Korean; kana or kanji → Japanese.
/// Latin text and other scripts give None (the window then searches the active language by meaning).
pub fn detect(text: &str) -> Option<Lang> {
    let (mut ko, mut ja) = (0usize, 0usize);
    for c in text.chars() {
        match c {
            '\u{AC00}'..='\u{D7A3}' | '\u{1100}'..='\u{11FF}' | '\u{3130}'..='\u{318F}' => ko += 1,
            '\u{3040}'..='\u{30FF}' | '\u{31F0}'..='\u{31FF}' | '\u{FF66}'..='\u{FF9F}' | '\u{4E00}'..='\u{9FFF}'
            | '\u{3400}'..='\u{4DBF}' | '々' => ja += 1,
            _ => {}
        }
    }
    match (ja, ko) {
        (0, 0) => None,
        (j, k) if k > j => Some(Lang::Ko),
        _ => Some(Lang::Ja),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_plain_word() {
        assert_eq!(sanitize("食べる"), Some(Query { text: "食べる".into(), truncated: false }));
    }

    #[test]
    fn trims_whitespace_and_collapses_runs() {
        assert_eq!(sanitize("  \r\n\t먹어요 \n\n 많이  ").unwrap().text, "먹어요 많이");
    }

    #[test]
    fn removes_control_and_invisible_characters() {
        assert_eq!(sanitize("食\u{200B}べ\u{202E}る\u{0007}").unwrap().text, "食べる");
        assert_eq!(sanitize("\u{FEFF}\u{2066}word\u{2069}").unwrap().text, "word");
    }

    #[test]
    fn trims_surrounding_punctuation_only() {
        assert_eq!(sanitize("「勉強」。").unwrap().text, "勉強");
        assert_eq!(sanitize("\"hello, world\"").unwrap().text, "hello, world");
    }

    #[test]
    fn caps_the_length_by_characters() {
        let long = "あ".repeat(200);
        let q = sanitize(&long).unwrap();
        assert_eq!(q.text.chars().count(), MAX_CHARS);
        assert!(q.truncated);
        let exact = "가".repeat(MAX_CHARS);
        assert!(!sanitize(&exact).unwrap().truncated);
    }

    #[test]
    fn a_cut_never_ends_in_a_space() {
        let s = format!("{} {}", "a".repeat(MAX_CHARS - 1), "b".repeat(10));
        let q = sanitize(&s).unwrap();
        assert!(q.truncated);
        assert!(!q.text.ends_with(' '));
    }

    #[test]
    fn nothing_usable_gives_none() {
        assert_eq!(sanitize(""), None);
        assert_eq!(sanitize(" \n\t "), None);
        assert_eq!(sanitize("\u{200B}\u{200B}"), None);
        assert_eq!(sanitize("「」。"), None);
    }

    #[test]
    fn markup_is_kept_as_inert_text() {
        // Rendering is plain text in the window; sanitize does not interpret markup.
        assert_eq!(sanitize("<b>x</b>").unwrap().text, "<b>x</b>");
    }

    #[test]
    fn detects_the_language_by_script() {
        assert_eq!(detect("食べる"), Some(Lang::Ja));
        assert_eq!(detect("たべる"), Some(Lang::Ja));
        assert_eq!(detect("テレビ"), Some(Lang::Ja));
        assert_eq!(detect("먹어요"), Some(Lang::Ko));
        assert_eq!(detect("water"), None);
        assert_eq!(detect("한국어 漢字"), Some(Lang::Ko));
        assert_eq!(detect("漢字 한"), Some(Lang::Ja));
    }
}
