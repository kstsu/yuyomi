import { toKatakana, toRomaji } from 'wanakana';

export type KanaGroup = 'basic' | 'dakuten' | 'combo';
export interface KanaEntry {
  kana: string;
  romaji: string;
  group: KanaGroup;
  row: string;
}

/** Gojūon table rows (hiragana). Empty strings are gaps in the grid. */
export const BASIC_ROWS: [string, string[]][] = [
  ['a', ['あ', 'い', 'う', 'え', 'お']],
  ['k', ['か', 'き', 'く', 'け', 'こ']],
  ['s', ['さ', 'し', 'す', 'せ', 'そ']],
  ['t', ['た', 'ち', 'つ', 'て', 'と']],
  ['n', ['な', 'に', 'ぬ', 'ね', 'の']],
  ['h', ['は', 'ひ', 'ふ', 'へ', 'ほ']],
  ['m', ['ま', 'み', 'む', 'め', 'も']],
  ['y', ['や', '', 'ゆ', '', 'よ']],
  ['r', ['ら', 'り', 'る', 'れ', 'ろ']],
  ['w', ['わ', '', '', '', 'を']],
  ['n̄', ['ん', '', '', '', '']],
];

export const DAKUTEN_ROWS: [string, string[]][] = [
  ['g', ['が', 'ぎ', 'ぐ', 'げ', 'ご']],
  ['z', ['ざ', 'じ', 'ず', 'ぜ', 'ぞ']],
  ['d', ['だ', 'ぢ', 'づ', 'で', 'ど']],
  ['b', ['ば', 'び', 'ぶ', 'べ', 'ぼ']],
  ['p', ['ぱ', 'ぴ', 'ぷ', 'ぺ', 'ぽ']],
];

const COMBO_BASES = ['き', 'し', 'ち', 'に', 'ひ', 'み', 'り', 'ぎ', 'じ', 'び', 'ぴ'];
export const COMBO_ROWS: [string, string[]][] = COMBO_BASES.map((b) => [
  toRomaji(b + 'ゃ').slice(0, -1),
  [b + 'ゃ', b + 'ゅ', b + 'ょ'],
]);

export type Script = 'hiragana' | 'katakana';

export function convert(kana: string, script: Script): string {
  return script === 'katakana' ? toKatakana(kana) : kana;
}

/** Standard Hepburn romaji for display (を → wo, ん → n). */
export function romajiOf(kana: string): string {
  return toRomaji(kana);
}

export function allKana(script: Script): KanaEntry[] {
  const out: KanaEntry[] = [];
  const add = (rows: [string, string[]][], group: KanaGroup) => {
    for (const [row, cells] of rows)
      for (const c of cells) if (c) out.push({ kana: convert(c, script), romaji: romajiOf(c), group, row });
  };
  add(BASIC_ROWS, 'basic');
  add(DAKUTEN_ROWS, 'dakuten');
  add(COMBO_ROWS, 'combo');
  return out;
}

/** Accept common alternative romanizations in quizzes. */
const ALIASES: Record<string, string[]> = {
  shi: ['si'], chi: ['ti'], tsu: ['tu'], fu: ['hu'], ji: ['zi', 'di'], zu: ['du'],
  wo: ['o'], n: ['nn'], sha: ['sya'], shu: ['syu'], sho: ['syo'], cha: ['tya', 'cya'],
  chu: ['tyu', 'cyu'], cho: ['tyo', 'cyo'], ja: ['zya', 'jya'], ju: ['zyu', 'jyu'], jo: ['zyo', 'jyo'],
};

export function romajiMatches(expected: string, answer: string): boolean {
  const a = answer.trim().toLowerCase();
  return a === expected || (ALIASES[expected] ?? []).includes(a);
}
