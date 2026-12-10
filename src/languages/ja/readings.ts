/**
 * Whisper writes Japanese the usual way, with kanji (私は学生です), while the pronunciation check compares sounds in
 * kana. These helpers turn the kanji in a transcript back into kana using readings we already know: first the
 * target's own text and reading, then the vocabulary. Kanji that stay unknown are left alone and simply count as
 * different sounds, exactly as before.
 */

const HAN_RUN = /[\p{Script=Han}々〆ヶ]+/gu;
const HAS_HAN = /[\p{Script=Han}々〆ヶ]/u;

/** A written form and how it is read, e.g. 友達 → ともだち. */
export type ReadingPair = readonly [surface: string, reading: string];

const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Splits a written form into its kanji runs and the kana around them, and finds which part of the reading belongs
 * to each run: 駅で友達に会います / えきでともだちにあいます → 駅 えき, 友達 ともだち, 会 あ.
 * Returns no pairs when the kana around the kanji do not line up with the reading.
 */
export function alignReading(surface: string, reading: string): ReadingPair[] {
  const runs = [...surface.matchAll(HAN_RUN)];
  if (!runs.length) return [];
  let pattern = '^';
  let last = 0;
  for (const r of runs) {
    pattern += escapeRe(toHiragana(surface.slice(last, r.index)));
    pattern += '(.+?)';
    last = r.index + r[0].length;
  }
  pattern += `${escapeRe(toHiragana(surface.slice(last)))}$`;
  const m = new RegExp(pattern, 'u').exec(toHiragana(reading));
  if (!m) return [];
  return runs.map((r, i): ReadingPair => [r[0], m[i + 1]]);
}

/**
 * Pairs a dictionary word contributes: the whole word, its stem when the ending changes (食べる → 食べ, so
 * 食べます is found), and the noun of a する verb (勉強する → 勉強). Only forms with kanji are useful here.
 */
export function wordReadingPairs(word: string, reading: string): ReadingPair[] {
  if (!HAS_HAN.test(word)) return [];
  const out: ReadingPair[] = [[word, reading]];
  const w = [...word], r = [...reading];
  if (word.endsWith('する') && reading.endsWith('する')) {
    out.push([w.slice(0, -2).join(''), r.slice(0, -2).join('')]);
  } else if (w.length >= 2 && r.length >= 2 && w[w.length - 1] === r[r.length - 1] && /[ぁ-ん]/.test(w[w.length - 1])) {
    const stem = w.slice(0, -1).join('');
    if (HAS_HAN.test(stem)) out.push([stem, r.slice(0, -1).join('')]);
  }
  // Compound kanji inside the word (学生 in 学生証) are reliable on their own; single kanji are too ambiguous.
  for (const [s, rd] of alignReading(word, reading)) if ([...s].length >= 2) out.push([s, rd]);
  const seen = new Set<string>();
  return out.filter(([s, rd]) => {
    if (s === '' || rd === '' || !HAS_HAN.test(s) || seen.has(s)) return false;
    seen.add(s);
    return true;
  });
}

/**
 * Replaces the kanji forms found in `transcript` with their kana readings. `pairs` are tried in the given order
 * groups (put the target's own pairs first); within the list, longer written forms win.
 */
export function readTranscript(transcript: string, ...groups: ReadingPair[][]): string {
  let out = transcript;
  for (const pairs of groups) {
    if (!HAS_HAN.test(out)) break;
    const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
    for (const [surface, reading] of sorted) if (out.includes(surface)) out = out.replaceAll(surface, reading);
  }
  return out;
}
