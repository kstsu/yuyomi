//! Cheap dictionary-form guesses for inflected Japanese and Korean words, used by look-up.
//!
//! These are candidates, not analyses: the look-up window keeps only the ones that are real words in the app's
//! word lists, so an occasional nonsense candidate does no harm. Candidates are ordered by how few rules produced
//! them, so `食べました` offers `食べます` and then `食べる`.

use std::collections::HashSet;

/// Upper bound on candidates per word, so a long selection can't blow up the search.
const MAX_CANDIDATES: usize = 40;
const MAX_DEPTH: usize = 4;

// Word classes a form can have. A rule applies when the current form may be one of `from_class`, and the result
// gets `to_class`. The selected text itself may be anything.
const V1: u16 = 1; // ichidan verb (食べる)
const V5: u16 = 2; // godan verb (書く)
const VK: u16 = 4; // 来る
const VS: u16 = 8; // する
const ADJ: u16 = 16; // i-adjective, and the adjective-like ない / たい forms
const MASU: u16 = 32; // polite ます form
const TE: u16 = 64; // て / で form
const STEM: u16 = 128; // noun, na-adjective or stem: nothing further to undo
const ANY: u16 = u16::MAX;

/// (inflected ending, replacement, may apply to, result class)
type Rule = (&'static str, &'static str, u16, u16);

const JA_RULES: &[Rule] = &[
    // polite
    ("ませんでした", "ます", ANY, MASU),
    ("ました", "ます", ANY, MASU),
    ("ません", "ます", ANY, MASU),
    ("ましょう", "ます", ANY, MASU),
    ("まして", "ます", ANY, MASU),
    ("ます", "る", ANY | MASU, V1),
    ("います", "う", ANY | MASU, V5),
    ("きます", "く", ANY | MASU, V5),
    ("ぎます", "ぐ", ANY | MASU, V5),
    ("します", "す", ANY | MASU, V5),
    ("します", "する", ANY | MASU, VS),
    ("ちます", "つ", ANY | MASU, V5),
    ("にます", "ぬ", ANY | MASU, V5),
    ("びます", "ぶ", ANY | MASU, V5),
    ("みます", "む", ANY | MASU, V5),
    ("ります", "る", ANY | MASU, V5),
    ("きます", "くる", ANY | MASU, VK),
    // negative (behaves like an i-adjective, so なかった → ない first)
    ("ない", "る", ADJ, V1),
    ("わない", "う", ADJ, V5),
    ("かない", "く", ADJ, V5),
    ("がない", "ぐ", ADJ, V5),
    ("さない", "す", ADJ, V5),
    ("たない", "つ", ADJ, V5),
    ("なない", "ぬ", ADJ, V5),
    ("ばない", "ぶ", ADJ, V5),
    ("まない", "む", ADJ, V5),
    ("らない", "る", ADJ, V5),
    ("しない", "する", ADJ, VS),
    ("こない", "くる", ADJ, VK),
    // want to
    ("たい", "る", ADJ, V1),
    ("いたい", "う", ADJ, V5),
    ("きたい", "く", ADJ, V5),
    ("ぎたい", "ぐ", ADJ, V5),
    ("したい", "す", ADJ, V5),
    ("したい", "する", ADJ, VS),
    ("ちたい", "つ", ADJ, V5),
    ("にたい", "ぬ", ADJ, V5),
    ("びたい", "ぶ", ADJ, V5),
    ("みたい", "む", ADJ, V5),
    ("りたい", "る", ADJ, V5),
    // i-adjectives
    ("かった", "い", ANY, ADJ),
    ("くない", "い", ADJ, ADJ),
    ("くて", "い", ANY, ADJ),
    ("ければ", "い", ANY, ADJ),
    ("く", "い", ANY, ADJ),
    ("さ", "い", ANY, ADJ),
    ("そう", "い", ANY, ADJ),
    // past and て-form
    ("た", "る", ANY, V1),
    ("て", "る", ANY | TE, V1),
    ("いた", "く", ANY, V5),
    ("いて", "く", ANY | TE, V5),
    ("いだ", "ぐ", ANY, V5),
    ("いで", "ぐ", ANY | TE, V5),
    ("した", "す", ANY, V5),
    ("して", "す", ANY | TE, V5),
    ("した", "する", ANY, VS),
    ("して", "する", ANY | TE, VS),
    ("った", "う", ANY, V5),
    ("った", "つ", ANY, V5),
    ("った", "る", ANY, V5),
    ("って", "う", ANY | TE, V5),
    ("って", "つ", ANY | TE, V5),
    ("って", "る", ANY | TE, V5),
    ("んだ", "ぬ", ANY, V5),
    ("んだ", "ぶ", ANY, V5),
    ("んだ", "む", ANY, V5),
    ("んで", "ぬ", ANY | TE, V5),
    ("んで", "ぶ", ANY | TE, V5),
    ("んで", "む", ANY | TE, V5),
    ("った", "く", ANY, V5), // 行った → 行く
    ("って", "く", ANY | TE, V5),
    ("きた", "くる", ANY, VK),
    ("きて", "くる", ANY | TE, VK),
    // ている / てる / ていた: back to the て-form
    ("ている", "て", V1, TE),
    ("でいる", "で", V1, TE),
    ("てる", "て", ANY, TE),
    ("でる", "で", ANY, TE),
    // conditional and volitional
    ("れば", "る", ANY, V1 | V5),
    ("えば", "う", ANY, V5),
    ("けば", "く", ANY, V5),
    ("げば", "ぐ", ANY, V5),
    ("せば", "す", ANY, V5),
    ("てば", "つ", ANY, V5),
    ("ねば", "ぬ", ANY, V5),
    ("べば", "ぶ", ANY, V5),
    ("めば", "む", ANY, V5),
    ("すれば", "する", ANY, VS),
    ("よう", "る", ANY, V1),
    ("おう", "う", ANY, V5),
    ("こう", "く", ANY, V5),
    ("ごう", "ぐ", ANY, V5),
    ("そう", "す", ANY, V5),
    ("とう", "つ", ANY, V5),
    ("のう", "ぬ", ANY, V5),
    ("ぼう", "ぶ", ANY, V5),
    ("もう", "む", ANY, V5),
    ("ろう", "る", ANY, V5),
    ("しよう", "する", ANY, VS),
    // たら / だら: back to the past form
    ("たら", "た", ANY, ANY),
    ("だら", "だ", ANY, ANY),
    // imperative
    ("ろ", "る", ANY, V1),
    ("しろ", "する", ANY, VS),
    ("え", "う", ANY, V5),
    ("け", "く", ANY, V5),
    ("げ", "ぐ", ANY, V5),
    ("せ", "す", ANY, V5),
    ("て", "つ", ANY | TE, V5),
    ("ね", "ぬ", ANY, V5),
    ("べ", "ぶ", ANY, V5),
    ("め", "む", ANY, V5),
    ("れ", "る", ANY, V5),
    // passive / potential / causative (all conjugate like ichidan verbs)
    ("られる", "る", V1, V1),
    ("させる", "る", V1, V1),
    ("させる", "する", V1, VS),
    ("われる", "う", V1, V5),
    ("かれる", "く", V1, V5),
    ("がれる", "ぐ", V1, V5),
    ("される", "す", V1, V5),
    ("たれる", "つ", V1, V5),
    ("なれる", "ぬ", V1, V5),
    ("ばれる", "ぶ", V1, V5),
    ("まれる", "む", V1, V5),
    ("される", "する", V1, VS),
    ("ける", "く", V1, V5),
    ("げる", "ぐ", V1, V5),
    ("める", "む", V1, V5),
    ("べる", "ぶ", V1, V5),
    ("れる", "る", V1, V5),
    ("える", "う", V1, V5),
    ("せる", "す", V1, V5),
    ("てる", "つ", V1, V5),
    ("ねる", "ぬ", V1, V5),
    ("かせる", "く", V1, V5),
    ("がせる", "ぐ", V1, V5),
    ("たせる", "つ", V1, V5),
    ("なせる", "ぬ", V1, V5),
    ("ばせる", "ぶ", V1, V5),
    ("ませる", "む", V1, V5),
    ("らせる", "る", V1, V5),
    ("わせる", "う", V1, V5),
    ("させる", "す", V1, V5),
    ("できる", "する", V1, VS),
    // suru-nouns and na-adjectives, copula
    ("する", "", VS, STEM),
    ("な", "", ANY, STEM),
    ("に", "", ANY, STEM),
    ("だ", "", ANY, STEM),
    ("です", "", ANY, STEM),
    ("でした", "", ANY, STEM),
    ("だった", "", ANY, STEM),
    ("じゃない", "", ANY, STEM),
    ("ではない", "", ANY, STEM),
];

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
            for &(from, to, may, result) in JA_RULES {
                if class & may == 0 {
                    continue;
                }
                let Some(stem) = form.strip_suffix(from) else { continue };
                if stem.is_empty() && to.is_empty() {
                    continue;
                }
                let base = format!("{stem}{to}");
                // A one-kana leftover (e.g. "る" from "た") is never a useful word.
                if base.chars().count() < 2 && !base.chars().any(is_kanji) {
                    continue;
                }
                if seen.insert(base.clone()) {
                    out.push(base.clone());
                    next.push((base, result));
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

/// Ending strings, longest first; what remains is a verb stem or a noun.
const KO_ENDINGS: &[&str] = &[
    "었습니다", "았습니다", "였습니다", "겠습니다", "었어요", "았어요", "였어요", "습니까", "습니다", "으세요", "으면서",
    "으니까", "었어", "았어", "였어", "었다", "았다", "였다", "어요", "아요", "여요", "세요", "셨어요", "니까", "면서", "지만",
    "는데", "은데", "어서", "아서", "으면", "지요", "네요", "거든요", "고요", "어", "아", "요", "죠", "고", "면", "서", "는", "은", "을",
    "기", "지", "게", "다",
];

/// Particles and the copula after a noun (학교에서, 학생이에요).
const KO_PARTICLES: &[&str] = &[
    "이에요", "예요", "입니다", "이었어요", "였어요", "이다", "에서는", "에서", "에게", "한테", "께서", "부터", "까지", "처럼", "보다",
    "하고", "이랑", "으로", "은", "는", "이", "가", "을", "를", "에", "의", "도", "로", "와", "과", "만", "랑", "나",
];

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
    // ㅅ-irregular: 지어 → 짓, 나아 → 낫 (the ㅅ vanishes before a vowel).
    if last.l == L_IEUNG && (last.v == V_A || last.v == V_EO) {
        let mut chars: Vec<char> = stem.chars().collect();
        chars.pop();
        let rest: String = chars.into_iter().collect();
        if let Some(s) = with_last(&rest, |s| (s.t == T_NONE).then_some(Syl { t: T_S, ..s })) {
            out.push(s);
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
    // ㅂ-irregular: 더워 → 덥, 추워 → 춥 (워/와 after a syllable without a final).
    if last.l == L_IEUNG && (last.v == V_WO || last.v == V_WA) {
        let mut chars: Vec<char> = stem.chars().collect();
        chars.pop();
        let rest: String = chars.into_iter().collect();
        if let Some(s) = with_last(&rest, |s| (s.t == T_NONE).then_some(Syl { t: T_B, ..s })) {
            out.push(s);
        }
    }
    // 르-irregular: 몰라 → 모르, 불러 → 부르.
    if last.l == L_R && (last.v == V_A || last.v == V_EO) {
        let mut chars: Vec<char> = stem.chars().collect();
        chars.pop();
        let rest: String = chars.into_iter().collect();
        if let Some(mut s) = with_last(&rest, |s| (s.t == T_L).then_some(Syl { t: T_NONE, ..s })) {
            s.push('르');
            out.push(s);
        }
    }
    out
}

// Which endings a stem was found before; they decide which dropped final consonant is worth guessing.
const DROP_L: u8 = 1; // ㄹ vanishes before ㄴ, ㅂ, ㅅ and the ㄹ adnominal: 사는, 삽니다, 사세요
const DROP_S: u8 = 2; // ㅅ vanishes before 으 and 아/어: 지으면
const DROP_H: u8 = 4; // ㅎ vanishes before ㄴ, ㄹ, 면, 니까: 파란, 파라면

/// Endings that make a stem worth a ㄹ / ㅅ / ㅎ guess.
const KO_DROP_ENDINGS: &[(&str, u8)] = &[
    ("는데", DROP_L), ("는", DROP_L), ("셨어요", DROP_L), ("세요", DROP_L),
    ("으세요", DROP_S), ("으면서", DROP_S), ("으니까", DROP_S), ("으면", DROP_S), ("은데", DROP_S), ("은", DROP_S), ("을", DROP_S),
    ("니까", DROP_H), ("면", DROP_H),
];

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
    for e in KO_ENDINGS {
        if let Some(stem) = word.strip_suffix(e) {
            let tag = KO_DROP_ENDINGS.iter().filter(|(d, _)| d == e).fold(0, |t, (_, x)| t | x);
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
}
