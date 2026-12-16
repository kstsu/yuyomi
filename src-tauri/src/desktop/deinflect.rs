//! Cheap dictionary-form guesses for inflected Japanese and Korean words, used by look-up.
//!
//! These are candidates, not analyses: the look-up window keeps only the ones that are real words in the app's
//! word lists, so an occasional nonsense candidate does no harm. Candidates are ordered by how few rules produced
//! them, so `食べました` offers `食べます` and then `食べる`.

use std::collections::HashSet;
use std::sync::LazyLock;

/// Upper bound on candidates per word, so a long selection can't blow up the search.
const MAX_CANDIDATES: usize = 40;
const MAX_DEPTH: usize = 4;

// Word classes a form can have. A rule applies when the current form may be one of its `may` classes, and the
// result gets its `result` class. The selected text itself may be anything.
const V1: u16 = 1; // ichidan verb (食べる)
const V5: u16 = 2; // godan verb (書く)
const VK: u16 = 4; // 来る
const VS: u16 = 8; // する
const ADJ: u16 = 16; // i-adjective, and the adjective-like ない / たい forms
const MASU: u16 = 32; // polite ます form
const TE: u16 = 64; // て / で form
const STEM: u16 = 128; // noun, na-adjective or stem: nothing further to undo
const ANY: u16 = u16::MAX;

struct Rule {
    /// Inflected ending.
    from: String,
    /// What replaces it.
    to: &'static str,
    /// Classes the current form may have for the rule to apply.
    may: u16,
    /// Class of the result.
    result: u16,
}

/// Columns of a godan row: the dictionary ending, then the a, i, e and o kana.
#[derive(Clone, Copy)]
enum Column { U, A, I, E, O }
use Column::{A, E, I, O, U};

/// The kana of each godan verb ending in the u, a, i, e and o columns (う takes わ in the a column).
const GODAN_ROWS: [[&str; 5]; 9] = [
    ["う", "わ", "い", "え", "お"],
    ["く", "か", "き", "け", "こ"],
    ["ぐ", "が", "ぎ", "げ", "ご"],
    ["す", "さ", "し", "せ", "そ"],
    ["つ", "た", "ち", "て", "と"],
    ["ぬ", "な", "に", "ね", "の"],
    ["ぶ", "ば", "び", "べ", "ぼ"],
    ["む", "ま", "み", "め", "も"],
    ["る", "ら", "り", "れ", "ろ"],
];

enum Entry {
    /// One rule: inflected ending, replacement, may apply to, result class.
    Fixed(&'static str, &'static str, u16, u16),
    /// A godan family: for every row of GODAN_ROWS, the kana in `Column` plus the suffix goes back to the
    /// dictionary ending, giving a godan verb.
    Godan(Column, &'static str, u16),
}
use Entry::{Fixed, Godan};

/// Rules in the order they are tried, which is the order their candidates come out in.
const JA_TABLE: &[Entry] = &[
    // polite
    Fixed("ませんでした", "ます", ANY, MASU),
    Fixed("ました", "ます", ANY, MASU),
    Fixed("ません", "ます", ANY, MASU),
    Fixed("ましょう", "ます", ANY, MASU),
    Fixed("まして", "ます", ANY, MASU),
    Fixed("ます", "る", ANY, V1),
    Godan(I, "ます", ANY),
    Fixed("します", "する", ANY, VS),
    Fixed("きます", "くる", ANY, VK),
    // negative (behaves like an i-adjective, so なかった → ない first)
    Fixed("ない", "る", ADJ, V1),
    Godan(A, "ない", ADJ),
    Fixed("しない", "する", ADJ, VS),
    Fixed("こない", "くる", ADJ, VK),
    // want to
    Fixed("たい", "る", ADJ, V1),
    Godan(I, "たい", ADJ),
    Fixed("したい", "する", ADJ, VS),
    // i-adjectives
    Fixed("かった", "い", ANY, ADJ),
    Fixed("くない", "い", ADJ, ADJ),
    Fixed("くて", "い", ANY, ADJ),
    Fixed("ければ", "い", ANY, ADJ),
    Fixed("く", "い", ANY, ADJ),
    Fixed("さ", "い", ANY, ADJ),
    Fixed("そう", "い", ANY, ADJ),
    // past and て-form
    Fixed("た", "る", ANY, V1),
    Fixed("て", "る", ANY, V1),
    Fixed("いた", "く", ANY, V5),
    Fixed("いて", "く", ANY, V5),
    Fixed("いだ", "ぐ", ANY, V5),
    Fixed("いで", "ぐ", ANY, V5),
    Fixed("した", "す", ANY, V5),
    Fixed("して", "す", ANY, V5),
    Fixed("した", "する", ANY, VS),
    Fixed("して", "する", ANY, VS),
    Fixed("った", "う", ANY, V5),
    Fixed("った", "つ", ANY, V5),
    Fixed("った", "る", ANY, V5),
    Fixed("って", "う", ANY, V5),
    Fixed("って", "つ", ANY, V5),
    Fixed("って", "る", ANY, V5),
    Fixed("んだ", "ぬ", ANY, V5),
    Fixed("んだ", "ぶ", ANY, V5),
    Fixed("んだ", "む", ANY, V5),
    Fixed("んで", "ぬ", ANY, V5),
    Fixed("んで", "ぶ", ANY, V5),
    Fixed("んで", "む", ANY, V5),
    Fixed("った", "く", ANY, V5), // 行った → 行く
    Fixed("って", "く", ANY, V5),
    Fixed("きた", "くる", ANY, VK),
    Fixed("きて", "くる", ANY, VK),
    // ている / てる / ていた: back to the て-form
    Fixed("ている", "て", V1, TE),
    Fixed("でいる", "で", V1, TE),
    Fixed("てる", "て", ANY, TE),
    Fixed("でる", "で", ANY, TE),
    // conditional and volitional
    Fixed("れば", "る", ANY, V1 | V5),
    Godan(E, "ば", ANY),
    Fixed("すれば", "する", ANY, VS),
    Fixed("よう", "る", ANY, V1),
    Godan(O, "う", ANY),
    Fixed("しよう", "する", ANY, VS),
    // たら / だら: back to the past form
    Fixed("たら", "た", ANY, ANY),
    Fixed("だら", "だ", ANY, ANY),
    // imperative
    Fixed("ろ", "る", ANY, V1),
    Fixed("しろ", "する", ANY, VS),
    Godan(E, "", ANY),
    // passive / potential / causative (all conjugate like ichidan verbs)
    Fixed("られる", "る", V1, V1),
    Fixed("させる", "る", V1, V1),
    Fixed("させる", "する", V1, VS),
    Godan(A, "れる", V1),
    Fixed("される", "する", V1, VS),
    Godan(E, "る", V1),
    Godan(A, "せる", V1),
    Fixed("できる", "する", V1, VS),
    // suru-nouns and na-adjectives, copula
    Fixed("する", "", VS, STEM),
    Fixed("な", "", ANY, STEM),
    Fixed("に", "", ANY, STEM),
    Fixed("だ", "", ANY, STEM),
    Fixed("です", "", ANY, STEM),
    Fixed("でした", "", ANY, STEM),
    Fixed("だった", "", ANY, STEM),
    Fixed("じゃない", "", ANY, STEM),
    Fixed("ではない", "", ANY, STEM),
];

static JA_RULES: LazyLock<Vec<Rule>> = LazyLock::new(|| {
    let mut rules: Vec<Rule> = Vec::new();
    for entry in JA_TABLE {
        match *entry {
            Fixed(from, to, may, result) => rules.push(Rule { from: from.to_string(), to, may, result }),
            Godan(column, suffix, may) => {
                for row in GODAN_ROWS {
                    let (from, to) = (format!("{}{suffix}", row[column as usize]), row[U as usize]);
                    // The ichidan rule before the family already covers れば and られる.
                    if !rules.iter().any(|r| r.from == from && r.to == to) {
                        rules.push(Rule { from, to, may, result: V5 });
                    }
                }
            }
        }
    }
    rules
});

/// Particles that often trail a selected noun (学校で, 友達と).
const JA_PARTICLES: &[&str] = &["から", "まで", "より", "では", "には", "とは", "は", "が", "を", "に", "で", "と", "も", "の", "へ", "や", "ね", "よ"];

/// Japanese dictionary-form candidates, closest first. The input itself is not included.
pub fn japanese(word: &str) -> Vec<String> {
    let word = word.trim();
    let mut seen: HashSet<String> = HashSet::from([word.to_string()]);
    let mut out: Vec<String> = Vec::new();
    let mut frontier: Vec<(String, u16)> = vec![(word.to_string(), ANY)];
    for _ in 0..MAX_DEPTH {
        let mut next = Vec::new();
        for (form, class) in &frontier {
            for rule in JA_RULES.iter() {
                if class & rule.may == 0 {
                    continue;
                }
                let Some(stem) = form.strip_suffix(rule.from.as_str()) else { continue };
                if stem.is_empty() && rule.to.is_empty() {
                    continue;
                }
                let base = format!("{stem}{}", rule.to);
                // A one-kana leftover (e.g. "る" from "た") is never a useful word.
                if base.chars().count() < 2 && !base.chars().any(is_kanji) {
                    continue;
                }
                if seen.insert(base.clone()) {
                    out.push(base.clone());
                    next.push((base, rule.result));
                }
                if out.len() >= MAX_CANDIDATES {
                    return out;
                }
            }
        }
        if next.is_empty() {
            break;
        }
        frontier = next;
    }
    // Strip one trailing particle from the selection itself: 学校で → 学校.
    for p in JA_PARTICLES {
        if let Some(stem) = word.strip_suffix(p) {
            if !stem.is_empty() && seen.insert(stem.to_string()) {
                out.push(stem.to_string());
            }
        }
    }
    out.truncate(MAX_CANDIDATES);
    out
}

fn is_kanji(c: char) -> bool {
    matches!(c, '\u{4E00}'..='\u{9FFF}' | '\u{3400}'..='\u{4DBF}' | '々')
}

// ---- Korean ---------------------------------------------------------------------------------------------------

const SBASE: u32 = 0xAC00;
const SCOUNT: u32 = 11172;
const VCOUNT: u32 = 21;
const TCOUNT: u32 = 28;

// Medial vowel indices.
const V_A: u32 = 0; // ㅏ
const V_AE: u32 = 1; // ㅐ
const V_YAE: u32 = 3; // ㅒ
const V_EO: u32 = 4; // ㅓ
const V_YA: u32 = 2; // ㅑ
const V_YEO: u32 = 6; // ㅕ
const V_O: u32 = 8; // ㅗ
const V_WA: u32 = 9; // ㅘ
const V_WAE: u32 = 10; // ㅙ
const V_OE: u32 = 11; // ㅚ
const V_U: u32 = 13; // ㅜ
const V_WO: u32 = 14; // ㅝ
const V_EU: u32 = 18; // ㅡ
const V_I: u32 = 20; // ㅣ
// Final consonant indices.
const T_NONE: u32 = 0;
const T_N: u32 = 4; // ㄴ
const T_D: u32 = 7; // ㄷ
const T_L: u32 = 8; // ㄹ
const T_B: u32 = 17; // ㅂ
const T_S: u32 = 19; // ㅅ
const T_SS: u32 = 20; // ㅆ
const T_H: u32 = 27; // ㅎ
// Initial consonant indices.
const L_IEUNG: u32 = 11; // ㅇ
const L_H: u32 = 18; // ㅎ
const L_R: u32 = 5; // ㄹ

#[derive(Clone, Copy)]
struct Syl {
    l: u32,
    v: u32,
    t: u32,
}

fn split(c: char) -> Option<Syl> {
    let s = (c as u32).checked_sub(SBASE)?;
    (s < SCOUNT).then_some(Syl { l: s / (VCOUNT * TCOUNT), v: (s % (VCOUNT * TCOUNT)) / TCOUNT, t: s % TCOUNT })
}

fn join(s: Syl) -> char {
    char::from_u32(SBASE + (s.l * VCOUNT + s.v) * TCOUNT + s.t).unwrap_or('\u{FFFD}')
}

/// Replaces the last syllable of `stem` with `f(last)`; None if the last character is not a hangul syllable.
fn with_last(stem: &str, f: impl Fn(Syl) -> Option<Syl>) -> Option<String> {
    let mut chars: Vec<char> = stem.chars().collect();
    let last = split(*chars.last()?)?;
    *chars.last_mut()? = join(f(last)?);
    Some(chars.into_iter().collect())
}

// Which endings a stem was found before; they decide which dropped final consonant is worth guessing.
const DROP_L: u8 = 1; // ㄹ vanishes before ㄴ, ㅂ, ㅅ and the ㄹ adnominal: 사는, 삽니다, 사세요
const DROP_S: u8 = 2; // ㅅ vanishes before 으 and 아/어: 지으면
const DROP_H: u8 = 4; // ㅎ vanishes before ㄴ, ㄹ, 면, 니까: 파란, 파라면

/// Ending strings, longest first, with the dropped final consonants worth guessing before them; what remains is a
/// verb stem or a noun.
const KO_ENDINGS: &[(&str, u8)] = &[
    ("었습니다", 0), ("았습니다", 0), ("였습니다", 0), ("겠습니다", 0), ("었어요", 0), ("았어요", 0), ("였어요", 0), ("습니까", 0),
    ("습니다", 0), ("으세요", DROP_S), ("으면서", DROP_S), ("으니까", DROP_S), ("었어", 0), ("았어", 0), ("였어", 0), ("었다", 0),
    ("았다", 0), ("였다", 0), ("어요", 0), ("아요", 0), ("여요", 0), ("세요", DROP_L), ("셨어요", DROP_L), ("니까", DROP_H),
    ("면서", 0), ("지만", 0), ("는데", DROP_L), ("은데", DROP_S), ("어서", 0), ("아서", 0), ("으면", DROP_S), ("지요", 0), ("네요", 0),
    ("거든요", 0), ("고요", 0), ("어", 0), ("아", 0), ("요", 0), ("죠", 0), ("고", 0), ("면", DROP_H), ("서", 0), ("는", DROP_L),
    ("은", DROP_S), ("을", DROP_S), ("기", 0), ("지", 0), ("게", 0), ("다", 0),
];

/// Particles and the copula after a noun (학교에서, 학생이에요).
const KO_PARTICLES: &[&str] = &[
    "이에요", "예요", "입니다", "이었어요", "였어요", "이다", "에서는", "에서", "에게", "한테", "께서", "부터", "까지", "처럼", "보다",
    "하고", "이랑", "으로", "은", "는", "이", "가", "을", "를", "에", "의", "도", "로", "와", "과", "만", "랑", "나",
];

fn drop_last(s: &str) -> &str {
    s.char_indices().next_back().map_or(s, |(i, _)| &s[..i])
}

/// Stems behind a vowel-merged syllable: 봐 → 보, 줘 → 주, 마셔 → 마시, 해 → 하, 써 → 쓰, 돼 → 되.
fn unmerge(stem: &str) -> Vec<String> {
    let mut out = vec![stem.to_string()];
    let Some(last) = stem.chars().last().and_then(split) else { return out };
    if last.t != T_NONE {
        return out;
    }
    let back: &[u32] = match last.v {
        V_WA => &[V_O],
        V_WO => &[V_U],
        V_YEO => &[V_I],
        V_WAE => &[V_OE],
        V_AE if last.l == L_H => &[V_A],
        V_EO => &[V_EU],
        _ => &[],
    };
    for &v in back {
        if let Some(s) = with_last(stem, |s| Some(Syl { v, ..s })) {
            out.push(s);
        }
    }
    // ㅡ dropped before 아: 아파 → 아프, 바빠 → 바쁘 (the vowel of the syllable before picks 아 or 어).
    if last.v == V_A && stem.chars().rev().nth(1).and_then(split).is_some_and(|p| p.v == V_A || p.v == V_O) {
        if let Some(s) = with_last(stem, |s| Some(Syl { v: V_EU, ..s })) {
            out.push(s);
        }
    }
    // ㅅ-irregular: 지어 → 짓, 나아 → 낫 (the ㅅ vanishes before a vowel). ㅂ-irregular: 더워 → 덥, 추워 → 춥 (워/와
    // after a syllable without a final).
    for (vowels, fin) in [([V_A, V_EO], T_S), ([V_WO, V_WA], T_B)] {
        if last.l == L_IEUNG && vowels.contains(&last.v) {
            if let Some(s) = with_last(drop_last(stem), |s| (s.t == T_NONE).then_some(Syl { t: fin, ..s })) {
                out.push(s);
            }
        }
    }
    // ㅎ-irregular, merged: 그래 → 그렇, 파래 → 파랗, 하얘 → 하얗.
    if matches!(last.v, V_AE | V_YAE) {
        let backs: &[u32] = if last.v == V_AE { &[V_EO, V_A] } else { &[V_YA] };
        for &v in backs {
            if let Some(s) = with_last(stem, |s| Some(Syl { v, t: T_H, ..s })) {
                out.push(s);
            }
        }
    }
    // 르-irregular: 몰라 → 모르, 불러 → 부르.
    if last.l == L_R && (last.v == V_A || last.v == V_EO) {
        if let Some(mut s) = with_last(drop_last(stem), |s| (s.t == T_L).then_some(Syl { t: T_NONE, ..s })) {
            s.push('르');
            out.push(s);
        }
    }
    out
}

/// Stems for one word: endings stripped, past/merged vowels undone, ㅂ니다 and adnominal ㄴ/ㄹ removed.
fn ko_stems(word: &str) -> Vec<String> {
    let mut stems: Vec<(String, u8)> = Vec::new();
    let push = |s: String, tag: u8, stems: &mut Vec<(String, u8)>| {
        if s.is_empty() {
            return;
        }
        match stems.iter_mut().find(|(x, _)| *x == s) {
            Some((_, t)) => *t |= tag,
            None => stems.push((s, tag)),
        }
    };
    for &(ending, tag) in KO_ENDINGS {
        if let Some(stem) = word.strip_suffix(ending) {
            push(stem.to_string(), tag, &mut stems);
        }
    }
    // 갑니다 / 갑니까 → 가 (ㅂ니다 is written into the last syllable).
    for e in ["니다", "니까"] {
        if let Some(stem) = word.strip_suffix(e) {
            if let Some(s) = with_last(stem, |s| (s.t == T_B).then_some(Syl { t: T_NONE, ..s })) {
                push(s, DROP_L, &mut stems);
            }
        }
    }
    // Adnominal 간 / 갈 → 가, and ㄷ-irregular 들어 → 듣 handled via ㄹ → ㄷ below.
    if let Some(s) = with_last(word, |s| matches!(s.t, T_N | T_L).then_some(Syl { t: T_NONE, ..s })) {
        push(s, DROP_L | DROP_H, &mut stems);
    }
    let mut out: Vec<(String, u8)> = Vec::new();
    for (stem, tag) in stems {
        let mut variants = vec![stem.clone()];
        // Past ㅆ: 갔 → 가, 봤 → 봐 → 보, 했 → 해 → 하, 먹었 → 먹 (었 is its own syllable).
        if let Some(s) = with_last(&stem, |s| (s.t == T_SS).then_some(Syl { t: T_NONE, ..s })) {
            variants.push(s);
        }
        for p in ["었", "았", "였"] {
            if let Some(s) = stem.strip_suffix(p) {
                if !s.is_empty() {
                    variants.push(s.to_string());
                }
            }
        }
        // ㄷ-irregular: 들 → 듣.
        if let Some(s) = with_last(&stem, |s| (s.t == T_L).then_some(Syl { t: T_D, ..s })) {
            variants.push(s);
        }
        for v in variants {
            for u in unmerge(&v) {
                push(u, tag, &mut out);
            }
        }
    }
    // Stems whose final consonant disappears before the ending: ㄹ (사는 → 살), ㅅ (지으면 → 짓), ㅎ (파란 → 파랗).
    // Last, and only for the endings that cause it, since they are guesses on top of every stem.
    let mut guesses: Vec<String> = Vec::new();
    for (flag, fin) in [(DROP_L, T_L), (DROP_S, T_S), (DROP_H, T_H)] {
        for (stem, tag) in &out {
            if tag & flag == 0 {
                continue;
            }
            if let Some(s) = with_last(stem, |s| (s.t == T_NONE).then_some(Syl { t: fin, ..s })) {
                guesses.push(s);
            }
        }
    }
    let mut out: Vec<String> = out.into_iter().map(|(s, _)| s).collect();
    for g in guesses {
        if !out.contains(&g) {
            out.push(g);
        }
    }
    out
}

/// Korean dictionary-form candidates (stem + 다, and bare nouns), closest first. The input is not included.
pub fn korean(text: &str) -> Vec<String> {
    let text = text.trim();
    let word = text.split_whitespace().next().unwrap_or("");
    let mut seen: HashSet<String> = HashSet::from([text.to_string()]);
    let mut out: Vec<String> = Vec::new();
    let mut add = |s: String, out: &mut Vec<String>| {
        if !s.is_empty() && out.len() < MAX_CANDIDATES && seen.insert(s.clone()) {
            out.push(s);
        }
    };
    if word != text {
        add(word.to_string(), &mut out);
    }
    // Nouns with a particle or the copula: 학교에서 → 학교.
    for p in KO_PARTICLES {
        if let Some(noun) = word.strip_suffix(p) {
            add(noun.to_string(), &mut out);
        }
    }
    for stem in ko_stems(word) {
        add(format!("{stem}다"), &mut out);
        // 하다 verbs: 공부해요 → 공부하다 and the noun 공부.
        if let Some(noun) = stem.strip_suffix('하') {
            add(noun.to_string(), &mut out);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn has(list: &[String], w: &str) -> bool {
        list.iter().any(|x| x == w)
    }

    #[test]
    fn japanese_polite_forms() {
        assert!(has(&japanese("食べます"), "食べる"));
        assert!(has(&japanese("食べました"), "食べる"));
        assert!(has(&japanese("書きません"), "書く"));
        assert!(has(&japanese("勉強します"), "勉強する"));
        assert!(has(&japanese("勉強します"), "勉強"));
        assert!(has(&japanese("来ます"), "来る"));
    }

    #[test]
    fn japanese_te_and_past_forms() {
        assert!(has(&japanese("書いて"), "書く"));
        assert!(has(&japanese("泳いだ"), "泳ぐ"));
        assert!(has(&japanese("飲んで"), "飲む"));
        assert!(has(&japanese("待った"), "待つ"));
        assert!(has(&japanese("行った"), "行く"));
        assert!(has(&japanese("話した"), "話す"));
        assert!(has(&japanese("見た"), "見る"));
    }

    #[test]
    fn japanese_chains_several_steps() {
        assert!(has(&japanese("飲んでいます"), "飲む"));
        assert!(has(&japanese("食べたくなかった"), "食べる"));
        assert!(has(&japanese("書かない"), "書く"));
        assert!(has(&japanese("読みたい"), "読む"));
    }

    #[test]
    fn japanese_adjectives_and_copula() {
        assert!(has(&japanese("高かった"), "高い"));
        assert!(has(&japanese("高くない"), "高い"));
        assert!(has(&japanese("高くて"), "高い"));
        assert!(has(&japanese("静かな"), "静か"));
        assert!(has(&japanese("静かでした"), "静か"));
    }

    #[test]
    fn japanese_particles_are_stripped() {
        assert!(has(&japanese("学校で"), "学校"));
        assert!(has(&japanese("友達と"), "友達"));
    }

    #[test]
    fn japanese_orders_closest_first_and_skips_the_input() {
        let c = japanese("食べました");
        assert!(!has(&c, "食べました"));
        let masu = c.iter().position(|x| x == "食べます").unwrap();
        let dict = c.iter().position(|x| x == "食べる").unwrap();
        assert!(masu < dict);
    }

    #[test]
    fn japanese_never_returns_one_kana_or_too_many() {
        for c in japanese("見た") {
            assert!(c.chars().count() >= 2 || c.chars().any(is_kanji), "{c}");
        }
        let repeated = "ませんでした".repeat(4);
        // The first rule that matches comes first; the input itself is never a candidate.
        let c = japanese(&repeated);
        assert_eq!(c.first().map(String::as_str), Some("ませんでしたませんでしたませんでしたます"));
        assert!(!has(&c, &repeated));
        assert!(japanese("").is_empty());
    }

    #[test]
    fn hangul_split_and_join_round_trip() {
        for c in ['가', '갔', '봐', '힣', '한'] {
            assert_eq!(join(split(c).unwrap()), c);
        }
        assert!(split('a').is_none());
    }

    #[test]
    fn korean_polite_endings() {
        assert!(has(&korean("먹어요"), "먹다"));
        assert!(has(&korean("먹었어요"), "먹다"));
        assert!(has(&korean("가요"), "가다"));
        assert!(has(&korean("갔어요"), "가다"));
        assert!(has(&korean("먹습니다"), "먹다"));
        assert!(has(&korean("갑니다"), "가다"));
    }

    #[test]
    fn korean_merged_vowels() {
        assert!(has(&korean("봐요"), "보다"));
        assert!(has(&korean("줘요"), "주다"));
        assert!(has(&korean("마셔요"), "마시다"));
        assert!(has(&korean("해요"), "하다"));
        assert!(has(&korean("했어요"), "하다"));
        assert!(has(&korean("써요"), "쓰다"));
        assert!(has(&korean("와요"), "오다"));
    }

    #[test]
    fn korean_irregulars() {
        assert!(has(&korean("더워요"), "덥다"));
        assert!(has(&korean("몰라요"), "모르다"));
        assert!(has(&korean("들어요"), "듣다"));
    }

    #[test]
    fn korean_hada_verbs_nouns_and_particles() {
        let c = korean("공부해요");
        assert!(has(&c, "공부하다"));
        assert!(has(&c, "공부"));
        assert!(has(&korean("학교에서"), "학교"));
        assert!(has(&korean("학생이에요"), "학생"));
        assert!(has(&korean("간"), "가다"));
    }

    #[test]
    fn korean_uses_the_first_word_of_a_phrase() {
        let c = korean("먹어요 많이");
        assert!(has(&c, "먹어요"));
        assert!(has(&c, "먹다"));
        assert!(korean("").is_empty());
    }

    #[test]
    fn japanese_tara_conditional() {
        assert!(has(&japanese("食べたら"), "食べる"));
        assert!(has(&japanese("書いたら"), "書く"));
        assert!(has(&japanese("読んだら"), "読む"));
        assert!(has(&japanese("高かったら"), "高い"));
        assert!(has(&japanese("行ったら"), "行く"));
    }

    #[test]
    fn japanese_godan_causative() {
        assert!(has(&japanese("書かせる"), "書く"));
        assert!(has(&japanese("飲ませる"), "飲む"));
        assert!(has(&japanese("泳がせる"), "泳ぐ"));
        assert!(has(&japanese("買わせる"), "買う"));
    }

    #[test]
    fn japanese_godan_potential() {
        assert!(has(&japanese("話せる"), "話す"));
        assert!(has(&japanese("待てる"), "待つ"));
        assert!(has(&japanese("死ねる"), "死ぬ"));
    }

    #[test]
    fn japanese_godan_passive() {
        for (passive, dict) in [
            ("言われる", "言う"),
            ("書かれる", "書く"),
            ("泳がれる", "泳ぐ"),
            ("話される", "話す"),
            ("待たれる", "待つ"),
            ("死なれる", "死ぬ"),
            ("呼ばれる", "呼ぶ"),
            ("読まれる", "読む"),
            ("取られる", "取る"),
            ("呼ばれました", "呼ぶ"),
        ] {
            assert!(has(&japanese(passive), dict), "{passive} should give {dict}");
        }
    }

    #[test]
    fn japanese_sareru_gives_the_su_verb_and_suru() {
        assert!(has(&japanese("話される"), "話す"));
        let c = japanese("勉強される");
        assert!(has(&c, "勉強する"));
        assert!(has(&c, "勉強"));
    }

    #[test]
    fn japanese_nu_verb_volitional_and_conditional() {
        assert!(has(&japanese("死のう"), "死ぬ"));
        assert!(has(&japanese("死ねば"), "死ぬ"));
    }

    #[test]
    fn japanese_imperative() {
        assert!(has(&japanese("食べろ"), "食べる"));
        assert!(has(&japanese("書け"), "書く"));
        assert!(has(&japanese("読め"), "読む"));
        assert!(has(&japanese("待て"), "待つ"));
        assert!(has(&japanese("勉強しろ"), "勉強する"));
    }

    #[test]
    fn japanese_new_rules_keep_the_cap_and_real_forms() {
        for w in ["食べさせられたら", "書かせてしまったら", "待てろ"] {
            assert!(japanese(w).len() <= MAX_CANDIDATES, "{w}");
        }
        assert!(has(&japanese("食べさせられたら"), "食べる"));
    }

    #[test]
    fn korean_eu_dropped_after_a_or_eo() {
        assert!(has(&korean("아파요"), "아프다"));
        assert!(has(&korean("바빠요"), "바쁘다"));
        assert!(has(&korean("배고파요"), "배고프다"));
    }

    #[test]
    fn korean_eu_dropped_regression() {
        assert!(has(&korean("예뻐요"), "예쁘다"));
        assert!(has(&korean("슬퍼요"), "슬프다"));
    }

    #[test]
    fn korean_common_verbs_do_not_get_irregular_guesses() {
        for (word, wrong) in [
            ("사요", "살다"),
            ("사다", "살다"),
            ("가요", "갈다"),
            ("가다", "갈다"),
            ("주다", "줄다"),
            ("나다", "날다"),
            ("나다", "낫다"),
            ("나다", "낳다"),
            ("지다", "짓다"),
            ("끄다", "끌다"),
        ] {
            assert!(!has(&korean(word), wrong), "{word} should not give {wrong}");
        }
        assert!(has(&korean("가세요"), "갈다"));
    }

    #[test]
    fn korean_rieul_dropping() {
        assert!(has(&korean("사는"), "살다"));
        assert!(has(&korean("압니다"), "알다"));
        assert!(has(&korean("만드는"), "만들다"));
        assert!(has(&korean("사세요"), "살다"));
    }

    #[test]
    fn korean_siot_and_hieut_irregulars() {
        assert!(has(&korean("지어요"), "짓다"));
        assert!(has(&korean("나아요"), "낫다"));
        assert!(has(&korean("지으면"), "짓다"));
        assert!(has(&korean("그래요"), "그렇다"));
        assert!(has(&korean("파란"), "파랗다"));
        assert!(has(&korean("빨개요"), "빨갛다"));
    }

    #[test]
    fn korean_extra_candidates_stay_capped_and_real_forms_come_first() {
        let c = korean("공부했었습니다");
        assert!(c.len() <= MAX_CANDIDATES);
        assert!(has(&c, "공부하다"));
        let pos = |w: &str| korean("먹었어요").iter().position(|x| x == w);
        assert!(pos("먹다").unwrap() < 5);
    }


    #[test]
    fn only_the_rows_the_ichidan_rules_cover_are_skipped_when_the_table_is_built() {
        let (fixed, godan) = JA_TABLE.iter().fold((0, 0), |(f, g), e| match e {
            Fixed(..) => (f + 1, g),
            Godan(..) => (f, g + 1),
        });
        // れば→る and られる→る come from the ichidan rows; any other skip would silently drop a godan row.
        assert_eq!(JA_RULES.len(), fixed + godan * GODAN_ROWS.len() - 2);
        for (from, to) in [("れば", "る"), ("られる", "る")] {
            assert_eq!(JA_RULES.iter().filter(|r| r.from == from && r.to == to).count(), 1, "{from}→{to}");
        }
    }
}
