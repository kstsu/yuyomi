import { compose } from './hangul';

/**
 * Typing Korean without a Korean keyboard: Revised Romanization letters become Hangul syllables
 * (hangeul → 한글). Pure functions; the live input behavior is in src/features/typing/convert.ts.
 *
 * Romanization is ambiguous, so the reading follows a few fixed rules (also shown to the learner in
 * TYPING_RULES below):
 * - Vowels take the longest match: eo ㅓ, eu ㅡ, ae ㅐ, yeo ㅕ, wa ㅘ, ui ㅢ and so on.
 * - A consonant before a vowel starts the next syllable, the way a Korean keyboard moves a final consonant:
 *   hangeul → 한글, meogeoyo → 머거요. Between two vowels the next syllable takes as many consonant letters
 *   as it can (akka → 아까), and the rest closes the syllable before (hakgyo → 학교).
 * - An apostrophe or hyphen ends a syllable, so a final consonant stays where it is: meog'eoyo → 먹어요,
 *   yeong-eo → 영어.
 * - At the end of a syllable k, t, p are read ㄱ, ㅅ, ㅂ (학, 것, 밥), the most common spellings. Any final
 *   can be typed with its letter (g, d, s, j, ch, h, kk, ss), and kh, th, ph type ㅋ, ㅌ, ㅍ.
 */

const VOWELS: readonly [string, string][] = [
  ['yae', 'ㅒ'], ['wae', 'ㅙ'], ['yeo', 'ㅕ'],
  ['ae', 'ㅐ'], ['ya', 'ㅑ'], ['eo', 'ㅓ'], ['ye', 'ㅖ'], ['wa', 'ㅘ'], ['oe', 'ㅚ'], ['yo', 'ㅛ'],
  ['wo', 'ㅝ'], ['we', 'ㅞ'], ['wi', 'ㅟ'], ['yu', 'ㅠ'], ['eu', 'ㅡ'], ['ui', 'ㅢ'],
  ['a', 'ㅏ'], ['e', 'ㅔ'], ['i', 'ㅣ'], ['o', 'ㅗ'], ['u', 'ㅜ'],
];

const INITIAL: Readonly<Record<string, string>> = {
  kk: 'ㄲ', tt: 'ㄸ', pp: 'ㅃ', ss: 'ㅆ', jj: 'ㅉ', ch: 'ㅊ',
  g: 'ㄱ', k: 'ㅋ', n: 'ㄴ', d: 'ㄷ', t: 'ㅌ', r: 'ㄹ', l: 'ㄹ', m: 'ㅁ', b: 'ㅂ', p: 'ㅍ', s: 'ㅅ', j: 'ㅈ', h: 'ㅎ',
};

const FINAL: Readonly<Record<string, string>> = {
  g: 'ㄱ', k: 'ㄱ', kk: 'ㄲ', gs: 'ㄳ', ks: 'ㄳ', n: 'ㄴ', nj: 'ㄵ', nh: 'ㄶ', d: 'ㄷ', t: 'ㅅ',
  l: 'ㄹ', r: 'ㄹ', lg: 'ㄺ', lk: 'ㄺ', lm: 'ㄻ', lb: 'ㄼ', lp: 'ㄼ', ls: 'ㄽ', lth: 'ㄾ', lph: 'ㄿ', lh: 'ㅀ',
  m: 'ㅁ', b: 'ㅂ', p: 'ㅂ', bs: 'ㅄ', ps: 'ㅄ', s: 'ㅅ', ss: 'ㅆ', ng: 'ㅇ', j: 'ㅈ', ch: 'ㅊ',
  kh: 'ㅋ', th: 'ㅌ', ph: 'ㅍ', h: 'ㅎ',
};

const VOWEL_LETTERS = new Set(['a', 'e', 'i', 'o', 'u', 'w', 'y']);
/** Letters typed between syllables to keep a final consonant in place (not shown). */
export const SYLLABLE_BREAK = /['’-]/;

/** One piece of a segment: a vowel (syllable nucleus) or a run of consonant letters. */
type Piece = { kind: 'v'; jamo: string } | { kind: 'c'; letters: string } | { kind: 'raw'; text: string };

/** Split letters into vowel nuclei and consonant runs. Letters that fit nowhere (a lone y) stay as typed. */
function pieces(segment: string): Piece[] {
  const out: Piece[] = [];
  let i = 0;
  while (i < segment.length) {
    if (VOWEL_LETTERS.has(segment[i])) {
      const match = VOWELS.find(([rr]) => segment.startsWith(rr, i));
      if (match) { out.push({ kind: 'v', jamo: match[1] }); i += match[0].length; }
      else { out.push({ kind: 'raw', text: segment[i] }); i += 1; }
      continue;
    }
    let j = i;
    while (j < segment.length && !VOWEL_LETTERS.has(segment[j])) j++;
    out.push({ kind: 'c', letters: segment.slice(i, j) });
    i = j;
  }
  return out;
}

/** Split a consonant run into the final of one syllable and the initial of the next (longest initial first). */
function splitBetween(run: string): { coda: string; onset: string; rest: string } {
  for (const n of [2, 1]) {
    if (run.length < n) continue;
    const onset = run.slice(-n), coda = run.slice(0, -n);
    if (INITIAL[onset] && (coda === '' || FINAL[coda])) return { coda, onset, rest: '' };
  }
  if (FINAL[run]) return { coda: run, onset: '', rest: '' };
  // No clean split: keep the longest initial, the longest final, and leave the middle as typed.
  const onset = INITIAL[run.slice(-2)] ? run.slice(-2) : INITIAL[run.slice(-1)] ? run.slice(-1) : '';
  const before = run.slice(0, run.length - onset.length);
  const coda = longestPrefix(before, FINAL);
  return { coda, onset, rest: before.slice(coda.length) };
}

function longestPrefix(s: string, table: Readonly<Record<string, string>>): string {
  for (let n = Math.min(3, s.length); n > 0; n--) if (table[s.slice(0, n)]) return s.slice(0, n);
  return '';
}

/** Consonant letters with no vowel yet, shown as single letters (ㅎ, ㄲ) the way a Korean keyboard shows them. */
function loneConsonants(letters: string): string {
  let out = '';
  let i = 0;
  while (i < letters.length) {
    const two = letters.slice(i, i + 2);
    if (INITIAL[two]) { out += INITIAL[two]; i += 2; }
    else if (INITIAL[letters[i]]) { out += INITIAL[letters[i]]; i += 1; }
    else { out += letters[i]; i += 1; }
  }
  return out;
}

/** The trailing consonants after the last vowel: a final if they form one, the rest as lone letters. */
function splitTrailing(run: string): { coda: string; rest: string } {
  if (FINAL[run]) return { coda: run, rest: '' };
  const coda = longestPrefix(run, FINAL);
  return { coda, rest: run.slice(coda.length) };
}

function composeSegment(segment: string): string {
  const ps = pieces(segment);
  let out = '';
  /** Syllable being built: initial (letters) and vowel; flushed when its final is known. */
  let pending: { onset: string; vowel: string } | null = null;
  let lead = '';
  const flush = (coda: string) => {
    if (!pending) return;
    out += compose({ l: pending.onset ? INITIAL[pending.onset] : 'ㅇ', v: pending.vowel, t: coda ? FINAL[coda] : '' });
    pending = null;
  };
  for (let k = 0; k < ps.length; k++) {
    const p = ps[k];
    if (p.kind === 'raw') { flush(''); out += lead + p.text; lead = ''; continue; }
    if (p.kind === 'v') {
      flush('');
      pending = { onset: lead, vowel: p.jamo };
      lead = '';
      continue;
    }
    const nextIsVowel = ps[k + 1]?.kind === 'v';
    if (!pending) {
      // Consonants at the start of the segment (or after a stray letter).
      if (nextIsVowel && INITIAL[p.letters]) { lead = p.letters; continue; }
      if (nextIsVowel) {
        const onset = INITIAL[p.letters.slice(-2)] ? p.letters.slice(-2) : INITIAL[p.letters.slice(-1)] ? p.letters.slice(-1) : '';
        out += p.letters.slice(0, p.letters.length - onset.length);
        lead = onset;
        continue;
      }
      out += loneConsonants(p.letters);
      continue;
    }
    if (nextIsVowel) {
      const { coda, onset, rest } = splitBetween(p.letters);
      flush(coda);
      out += rest;
      lead = onset;
    } else {
      const { coda, rest } = splitTrailing(p.letters);
      flush(coda);
      out += loneConsonants(rest);
    }
  }
  flush('');
  return out + lead;
}

/**
 * Convert Revised Romanization to Hangul: `hangeul` → 한글, `meog'eoyo` → 먹어요.
 * Letters are read case-insensitively; anything that is not a letter or a syllable break is kept as is.
 */
export function romanToHangul(text: string): string {
  return text.toLowerCase().split(/([^a-z'’-]+)/).map((chunk) => (
    /^[a-z'’-]*$/.test(chunk) ? chunk.split(SYLLABLE_BREAK).map(composeSegment).join('') : chunk
  )).join('');
}

/** The rules above in plain words, for the help next to Korean inputs. */
export const TYPING_RULES: readonly { example: string; result: string; note: string }[] = [
  { example: 'hangeul', result: '한글', note: 'Type the Revised Romanization of each syllable.' },
  { example: 'eo, eu, ae', result: 'ㅓ ㅡ ㅐ', note: 'Two-letter vowels are read first: eo, eu, ae, yeo, wa, ui.' },
  { example: 'meogeoyo', result: '머거요', note: 'A consonant before a vowel starts the next syllable.' },
  { example: "meog'eoyo", result: '먹어요', note: "Type ' or - to keep a final consonant before a vowel." },
  { example: 'kk, tt, pp, ss, jj', result: 'ㄲ ㄸ ㅃ ㅆ ㅉ', note: 'Double the letter for a tense consonant.' },
  { example: 'geot, bap', result: '것 밥', note: 'At the end of a syllable k, t, p mean ㄱ, ㅅ, ㅂ. Type kh, th, ph for ㅋ, ㅌ, ㅍ.' },
];
