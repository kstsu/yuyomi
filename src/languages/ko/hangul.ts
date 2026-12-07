/**
 * Hangul utilities: syllable (de)composition, standard pronunciation rules
 * (표준 발음법 — the main ones) and Revised Romanization.
 *
 * Index order follows Unicode: syllable = 0xAC00 + (L * 21 + V) * 28 + T.
 */

export const INITIALS = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
export const VOWELS = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
export const FINALS = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

const BASE = 0xac00, LAST = 0xd7a3;

export interface Syllable { l: string; v: string; t: string }

export const isSyllable = (ch: string) => { const c = ch.charCodeAt(0); return c >= BASE && c <= LAST; };

export function decompose(ch: string): Syllable | null {
  if (!isSyllable(ch)) return null;
  const i = ch.charCodeAt(0) - BASE;
  return { l: INITIALS[Math.floor(i / 588)], v: VOWELS[Math.floor((i % 588) / 28)], t: FINALS[i % 28] };
}

export function compose(s: Syllable): string {
  const l = INITIALS.indexOf(s.l), v = VOWELS.indexOf(s.v), t = FINALS.indexOf(s.t);
  if (l < 0 || v < 0 || t < 0) throw new Error(`cannot compose ${s.l}${s.v}${s.t}`);
  return String.fromCharCode(BASE + (l * 21 + v) * 28 + t);
}

/** Split text into letters (compatibility jamo), e.g. 한 → ㅎㅏㄴ. Non-hangul characters pass through. */
export function toJamo(text: string, dropSilentInitial = false): string[] {
  const out: string[] = [];
  for (const ch of text) {
    const s = decompose(ch);
    if (!s) { out.push(ch); continue; }
    if (!(dropSilentInitial && s.l === 'ㅇ')) out.push(s.l);
    out.push(s.v);
    if (s.t) out.push(...(DOUBLE_FINAL[s.t] ?? [s.t]));
  }
  return out;
}

const DOUBLE_FINAL: Record<string, [string, string]> = {
  ㄳ: ['ㄱ', 'ㅅ'], ㄵ: ['ㄴ', 'ㅈ'], ㄶ: ['ㄴ', 'ㅎ'], ㄺ: ['ㄹ', 'ㄱ'], ㄻ: ['ㄹ', 'ㅁ'], ㄼ: ['ㄹ', 'ㅂ'],
  ㄽ: ['ㄹ', 'ㅅ'], ㄾ: ['ㄹ', 'ㅌ'], ㄿ: ['ㄹ', 'ㅍ'], ㅀ: ['ㄹ', 'ㅎ'], ㅄ: ['ㅂ', 'ㅅ'],
};

/** Final consonant → its pronounced representative (받침 7대표음). */
const NEUTRAL: Record<string, string> = {
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ',
  ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ',
  ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ',
  ㅁ: 'ㅁ', ㄻ: 'ㅁ',
  ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ',
  ㅇ: 'ㅇ',
};
const ASPIRATE: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' };
const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' };
const NASAL: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };
const H_FINALS = new Set(['ㅎ', 'ㄶ', 'ㅀ']);
const withoutH = (t: string) => (t === 'ㄶ' ? 'ㄴ' : t === 'ㅀ' ? 'ㄹ' : '');

/**
 * Sino-Korean words where ㄴ + ㄹ is pronounced ㄴ + ㄴ instead of the default ㄹ + ㄹ
 * (표준 발음법 제20항 다만: 의견란 → 의견난, 생산량 → 생산냥). This depends on word origin and cannot be derived
 * from spelling, so it is a small list of common words, matched anywhere in the text. 등산로 is in our vocabulary.
 */
export const NIEUN_LIEUL_EXCEPTIONS = [
  '의견란', '임진란', '생산량', '결단력', '공권력', '동원령', '상견례', '횡단로', '이원론', '입원료', '구근류', '등산로', '판단력', '추진력',
];

/**
 * Verb/adjective stems whose final ㄴ/ㄵ/ㅁ/ㄻ tenses a following ㄱ/ㄷ/ㅅ/ㅈ (제24항: 신다 → 신따, 앉고 → 안꼬).
 * Spelling alone cannot tell a stem from a noun (신고 "report", 감지 "detection"), so only these stems are
 * tensed, and only before common endings. Stems that also occur as everyday nouns get the narrow ending list.
 */
const TENSE_STEMS_ANY = new Set(['앉', '얹', '젊', '굶', '닮', '껴안']);
const TENSE_STEMS_NARROW = new Set(['신', '안', '감', '삼', '담']);
const TENSE_ENDINGS_ANY = new Set(['다', '고', '지', '자', '습', '던', '더']);
const TENSE_ENDINGS_NARROW = new Set(['다', '습', '던', '더']);

export interface PronounceOptions {
  /** 경음화: ㄱ/ㄷ/ㅂ + plain stop → tense (학교 → 학꾜). Romanization leaves this out. */
  tensify?: boolean;
}

/**
 * Convert spelling to its standard pronunciation form, applying the main rules:
 * 연음 liaison, ㅎ dropping/aspiration (격음화), 구개음화 palatalization, 받침 neutralization,
 * 비음화 nasal assimilation, ㄹ assimilation (유음화 / ㄹ의 비음화) and optional 경음화.
 * Works across word boundaries inside a run of hangul (no spaces), which is how
 * sentences are compared after normalization.
 *
 * This implements the main rules only and is a heuristic: it does not know word boundaries or word origin, so a few
 * words need the exception lists above (NIEUN_LIEUL_EXCEPTIONS, tensing stems) and some irregular cases will still
 * differ from a dictionary. 사이시옷 (compound tensing) and ㅎ/ㄹ irregularities are not covered.
 */
export function pronounce(text: string, opts: PronounceOptions = {}): string {
  const tensify = opts.tensify ?? true;
  const chars = [...text];
  const syl: (Syllable | null)[] = chars.map(decompose);
  // Words whose ㄹ is pronounced ㄴ after a final ㄴ.
  const nieunAfter = new Set<number>();
  for (const word of NIEUN_LIEUL_EXCEPTIONS) {
    const pair = [...word].findIndex((c, k, w) => decompose(c)?.t === 'ㄴ' && decompose(w[k + 1] ?? '')?.l === 'ㄹ');
    for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) nieunAfter.add(at + pair);
  }
  // Stems whose final ㄴ/ㅁ tenses the next consonant: record by syllable index of the stem.
  const tenseNasal = new Set<number>();
  for (let i = 0; i + 1 < chars.length; i++) {
    const stemStart = chars[i - 1] === '껴' && chars[i] === '안';
    const stem = stemStart ? '껴안' : chars[i];
    const next = chars[i + 1];
    if ((TENSE_STEMS_ANY.has(stem) && TENSE_ENDINGS_ANY.has(next)) || (TENSE_STEMS_NARROW.has(stem) && TENSE_ENDINGS_NARROW.has(next))) tenseNasal.add(i);
  }
  for (let i = 0; i < syl.length; i++) {
    const a = syl[i];
    if (!a || !a.t) continue;
    const b = i + 1 < syl.length ? syl[i + 1] : null;
    if (!b) { a.t = NEUTRAL[a.t] ?? a.t; continue; }

    // 1. Next syllable starts with silent ㅇ: liaison.
    if (b.l === 'ㅇ') {
      if (a.t === 'ㅇ') continue;
      if (H_FINALS.has(a.t)) { // 좋아 → 조아, 않아 → 아나, 싫어 → 시러
        const rest = withoutH(a.t);
        a.t = '';
        if (rest) b.l = rest;
        continue;
      }
      if ((a.t === 'ㄷ' || a.t === 'ㅌ') && b.v === 'ㅣ') { b.l = a.t === 'ㄷ' ? 'ㅈ' : 'ㅊ'; a.t = ''; continue; } // 같이 → 가치
      const dbl = DOUBLE_FINAL[a.t];
      if (dbl) { a.t = dbl[0]; b.l = dbl[1] === 'ㅅ' ? 'ㅆ' : dbl[1]; continue; } // 읽어 → 일거, 없어 → 업써
      b.l = a.t; a.t = '';
      continue;
    }

    // 2. ㅎ-final before a consonant.
    if (H_FINALS.has(a.t)) {
      const rest = withoutH(a.t);
      if (ASPIRATE[b.l]) { b.l = ASPIRATE[b.l]; a.t = rest; }          // 좋다 → 조타
      else if (b.l === 'ㅅ') { b.l = 'ㅆ'; a.t = rest; }                // 좋습니다 → 조씀니다
      else if (b.l === 'ㄴ') { a.t = rest || 'ㄴ'; }                    // 놓는 → 논는
      else a.t = rest || 'ㄷ';
    }
    // 3a. Double final whose second letter aspirates with ㅎ: 넓히다 → 널피다, 앉히다 → 안치다, 읽히다 → 일키다.
    if (b.l === 'ㅎ' && DOUBLE_FINAL[a.t] && ASPIRATE[DOUBLE_FINAL[a.t][1]]) {
      const [first, second] = DOUBLE_FINAL[a.t];
      a.t = first;
      b.l = ASPIRATE[second];
    }
    // 3b. ㄷ/ㅌ + 히 (suffix -히-): palatalized, 굳히다 → 구치다, 닫히다 → 다치다, 붙히다 → 부치다.
    else if (b.l === 'ㅎ' && b.v === 'ㅣ' && (a.t === 'ㄷ' || a.t === 'ㅌ')) { a.t = ''; b.l = 'ㅊ'; continue; }
    // 3. Stop + ㅎ → aspirated (축하 → 추카, 입학 → 이팍, 못해 → 모태).
    if (b.l === 'ㅎ' && a.t) {
      const n = NEUTRAL[a.t];
      if (n === 'ㄱ' || n === 'ㄷ' || n === 'ㅂ') {
        const dbl = DOUBLE_FINAL[a.t];
        a.t = dbl && NEUTRAL[dbl[0]] !== n ? dbl[0] : '';
        b.l = ASPIRATE[n];
        if (!a.t) continue;
      }
    }
    if (!a.t) continue;
    // 밟- is pronounced 밥 before a consonant (밟다 → 밥따); before a vowel it follows the normal liaison (밟아 → 발바).
    if (a.t === 'ㄼ' && a.l === 'ㅂ' && a.v === 'ㅏ') a.t = 'ㅂ';
    // 4. Neutralize the final.
    a.t = NEUTRAL[a.t] ?? a.t;
    // 4b. Stem-final ㄴ/ㅁ tensifies the next stop/ㅅ/ㅈ: 신다 → 신따, 앉다 → 안따.
    if (tensify && tenseNasal.has(i) && (a.t === 'ㄴ' || a.t === 'ㅁ') && TENSE[b.l]) b.l = TENSE[b.l];
    // 5. ㄹ rules.
    if (a.t === 'ㄴ' && b.l === 'ㄹ' && nieunAfter.has(i)) b.l = 'ㄴ';    // 의견란 → 의견난, 생산량 → 생산냥
    else if (a.t === 'ㄴ' && b.l === 'ㄹ') a.t = 'ㄹ';                         // 신라 → 실라
    else if (a.t === 'ㄹ' && b.l === 'ㄴ') b.l = 'ㄹ';                    // 설날 → 설랄
    else if ((a.t === 'ㅁ' || a.t === 'ㅇ') && b.l === 'ㄹ') b.l = 'ㄴ';  // 심리 → 심니
    else if ((a.t === 'ㄱ' || a.t === 'ㅂ' || a.t === 'ㄷ') && b.l === 'ㄹ') b.l = 'ㄴ';  // 국립 → 궁닙, 몇 리 → 면니 (then nasalized below)
    // 6. Nasal assimilation (비음화): 한국말 → 한궁말, 입니다 → 임니다.
    if (NASAL[a.t] && (b.l === 'ㄴ' || b.l === 'ㅁ')) a.t = NASAL[a.t];
    // 7. Tensification after stops.
    else if (tensify && NASAL[a.t] && TENSE[b.l]) b.l = TENSE[b.l];
  }
  return syl.map((s, i) => (s ? compose(s) : chars[i])).join('');
}

const RR_INITIAL: Record<string, string> = {
  ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss',
  ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h',
};
const RR_VOWEL: Record<string, string> = {
  ㅏ: 'a', ㅐ: 'ae', ㅑ: 'ya', ㅒ: 'yae', ㅓ: 'eo', ㅔ: 'e', ㅕ: 'yeo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'wae',
  ㅚ: 'oe', ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'eu', ㅢ: 'ui', ㅣ: 'i',
};
const RR_FINAL: Record<string, string> = { ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng' };

/** Revised Romanization of Korean (based on pronunciation, without tensification). */
export function romanize(text: string): string {
  const p = [...pronounce(text, { tensify: false })];
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const s = decompose(p[i]);
    if (!s) { out += p[i]; continue; }
    const prev = i > 0 ? decompose(p[i - 1]) : null;
    out += prev?.t === 'ㄹ' && s.l === 'ㄹ' ? 'l' : RR_INITIAL[s.l];
    out += RR_VOWEL[s.v];
    if (s.t) out += RR_FINAL[NEUTRAL[s.t] ?? s.t] ?? '';
  }
  return out;
}

/** Normalize text for pronunciation scoring: NFC, hangul only, pronunciation form. */
export function normalizeKorean(text: string): string {
  const clean = text.normalize('NFC').replace(/[^가-힣]/g, '');
  return pronounce(clean);
}

/** Letter-level units for scoring; the silent initial ㅇ is dropped since it has no sound. */
export function koreanUnits(normalized: string): string[] {
  return toJamo(normalized, true);
}
