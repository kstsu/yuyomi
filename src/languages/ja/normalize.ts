import { toHiragana } from 'wanakana';

/**
 * Normalize Japanese text for pronunciation comparison:
 * katakana → hiragana, romaji → hiragana, strip punctuation/spaces,
 * long-vowel mark ー expanded to the preceding vowel.
 */
export function normalizeKana(text: string): string {
  let s = text.normalize('NFKC').toLowerCase();
  s = s.replace(/[\s、。，．,.!?！？「」『』（）()\[\]〜~…・"'-]/g, '');
  // katakana → hiragana by code point (keeps ー so we can expand it consistently)
  s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  s = expandChoonpu(s);
  // romaji fragments → kana (leave Japanese untouched)
  return toHiragana(s, { passRomaji: false });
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

