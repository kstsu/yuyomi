import { toHiragana } from 'wanakana';

const PUNCT_OR_SPACE = /[\p{P}\p{S}\s]/gu;
const MACRONS: Record<string, string> = { ā: 'aa', ī: 'ii', ū: 'uu', ē: 'ee', ō: 'ou' };

/**
 * Normalize Japanese text for pronunciation comparison (also fed Whisper output, which may contain
 * quotes, colons, dashes, numerals and macron romaji):
 * katakana → hiragana, romaji → hiragana, punctuation/symbols/spaces stripped,
 * long-vowel mark ー expanded to the preceding vowel (after the romaji conversion, so ko-hi- works).
 */
export function normalizeKana(text: string): string {
  let s = text.normalize('NFKC').toLowerCase();
  s = s.replace(/[āīūēō]/g, (c) => MACRONS[c]);
  s = s.replace(/(?<=[a-z])-/g, 'ー'); // a hyphen inside romaji is a long-vowel mark
  // Keep apostrophes for now: n'i is ん+い, which wanakana needs to see. ー is a letter, so it survives.
  s = s.replace(PUNCT_OR_SPACE, (c) => (c === "'" || c === '’' ? "'" : ''));
  // katakana → hiragana by code point (keeps ー so we can expand it consistently)
  s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // romaji fragments → kana (leave Japanese untouched), then expand ー, then drop whatever punctuation is left
  s = expandChoonpu(toHiragana(s, { passRomaji: false }));
  return s.replace(PUNCT_OR_SPACE, '');
}

const VOWEL_OF: Record<string, string> = {};
for (const [v, chars] of Object.entries({
  あ: 'あかさたなはまやらわがざだばぱぁゃ',
  い: 'いきしちにひみりぎじぢびぴぃ',
  う: 'うくすつぬふむゆるぐずづぶぷぅゅ',
  え: 'えけせてねへめれげぜでべぺぇ',
  お: 'おこそとのほもよろをごぞどぼぽぉょ',
})) for (const c of chars) VOWEL_OF[c] = v;

function expandChoonpu(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch === 'ー' && out) out += VOWEL_OF[out[out.length - 1]] ?? '';
    else out += ch;
  }
  return out;
}

/** Split hiragana into morae-ish units (small ゃゅょぁぃぅぇぉ attach to the previous kana). */
export function toMorae(kana: string): string[] {
  const out: string[] = [];
  for (const ch of kana) {
    if ('ゃゅょぁぃぅぇぉゎ'.includes(ch) && out.length) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

