/**
 * Look up: matches the selected text (and the dictionary forms Rust derived from it) against the course words and
 * kanji, then against a larger word list (src/data/<lang>/lookup.tsv) whose words have no card. Pure, so it is tested without a window; the mini window loads the lists only while it is open.
 */
import type { Kanji, LangId, Vocab } from '../lib/types';
import { kanjiCardId, vocabCardId } from '../languages/cardIds';
import { kanjiSpeakReading } from '../languages/ja/kanjiReading';

export interface Entry {
  /** The card and its level. Only course words and kanji have them. */
  card?: { id: string; level: string };
  word: string;
  reading: string;
  meaning: string;
  speak: string;
  speakKey?: string;
}

export interface Dictionary {
  lang: LangId;
  /** Words by written form and by reading (katakana folded to hiragana). */
  byWord: Map<string, Vocab[]>;
  byReading: Map<string, Vocab[]>;
  kanji: Map<string, Kanji>;
  /**
   * The larger list as plain text, one word per line: word, (Japanese) reading, other spellings, meaning, separated by
   * tabs. It is searched as it is, because 22,000 parsed entries would take many times the memory.
   */
  more: string;
}

/** Tells results apart: by card, or by spelling and reading for a word without one. */
export const entryKey = (e: Entry) => e.card?.id ?? `${e.word}|${e.reading}`;

/** Most results shown at once: the window is small. */
export const MAX_RESULTS = 6;
const MAX_KANJI = 4;

const HAN = /\p{Script=Han}/u;

/** カタカナ → かたかな, so ラーメン finds a word whose reading is written either way. */
export function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

const toKatakana = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

const LEVELS: Record<LangId, (level: number) => string> = {
  ja: (n) => `JLPT N${n}`,
  ko: (n) => ({ 1: 'TOPIK 1-2', 3: 'TOPIK 3-4', 5: 'TOPIK 5-6' } as Record<number, string>)[n] ?? 'TOPIK',
};

function push<K>(map: Map<K, Vocab[]>, key: K, v: Vocab) {
  const list = map.get(key);
  if (list) list.push(v);
  else map.set(key, [v]);
}

export function buildDictionary(lang: LangId, vocab: Vocab[], kanji: Kanji[] = [], more = ''): Dictionary {
  const byWord = new Map<string, Vocab[]>();
  const byReading = new Map<string, Vocab[]>();
  for (const v of vocab) {
    push(byWord, v.w, v);
    if (lang === 'ja') push(byReading, toHiragana(v.r), v);
  }
  return { lang, byWord, byReading, kanji: new Map(kanji.map((k) => [k.k, k])), more };
}

function wordEntry(d: Dictionary, v: Vocab): Entry {
  const ja = d.lang === 'ja';
  return {
    card: { id: vocabCardId(v), level: LEVELS[d.lang](v.level) }, word: v.w, reading: ja ? v.r : '', meaning: v.m,
    speak: ja ? v.r : v.w, ...(ja ? { speakKey: v.w } : {}),
  };
}

function kanjiEntry(k: Kanji): Entry {
  const reading = kanjiSpeakReading(k);
  // Affix readings (-び, ひと-) only make sense next to another word, so the short list leaves them out.
  const whole = (r: string) => !r.startsWith('-') && !r.endsWith('-');
  const readings = [...k.kun.filter(whole).slice(0, 2).map((r) => r.replace('.', '')), ...k.on.filter(whole).slice(0, 2)].join('、');
  return {
    card: { id: kanjiCardId(k), level: `JLPT N${k.level} kanji` }, word: k.k, reading: readings,
    meaning: k.meanings.slice(0, 4).join(', '), speak: reading, speakKey: reading,
  };
}

/** The lines of the larger list that have `form` as a spelling or reading, the ones usually written like that first. */
function linesWith(text: string, form: string): string[][] {
  const first: string[][] = [];
  const rest: string[][] = [];
  for (let at = text.indexOf(form); at !== -1; at = text.indexOf(form, at + 1)) {
    const startsField = at === 0 || text[at - 1] === '\n' || text[at - 1] === '\t';
    if (!startsField || text[at + form.length] !== '\t') continue;
    const start = text.lastIndexOf('\n', at - 1) + 1;
    const fields = text.slice(start, text.indexOf('\n', at)).split('\t');
    (start === at ? first : rest).push(fields);
  }
  return [...first, ...rest];
}

/**
 * Finds what the selection means, closest first: the text as selected, then its dictionary forms (食べました →
 * 食べる), then the longest known word it starts with (日本語の本 → 日本語), then (Japanese) each kanji in it. For each
 * of these forms the course words come before the larger list.
 */
export function lookUp(d: Dictionary, text: string, candidates: readonly string[]): Entry[] {
  const ja = d.lang === 'ja';
  const out: Entry[] = [];
  const seen = new Set<string>();
  const add = (e: Entry) => {
    const key = entryKey(e);
    if (out.length < MAX_RESULTS && !seen.has(key)) { seen.add(key); out.push(e); }
  };
  const words = (form: string): Vocab[] => {
    const exact = d.byWord.get(form) ?? [];
    if (!ja || HAN.test(form)) return exact;
    return [...exact, ...(d.byReading.get(toHiragana(form)) ?? [])];
  };

  const addMore = (form: string) => {
    for (const fields of linesWith(d.more, form)) {
      const meaning = fields.pop() ?? '';
      const [word, reading] = fields;
      if (out.some((e) => e.card && fields.includes(e.word) && (!ja || fields.includes(e.reading)))) continue;
      add({ word, reading: ja ? reading : '', meaning, speak: ja ? reading : word, ...(ja ? { speakKey: word } : {}) });
    }
  };
  const addForm = (form: string) => {
    for (const v of words(form)) add(wordEntry(d, v));
    for (const spelling of new Set(ja ? [form, toHiragana(form), toKatakana(form)] : [form])) addMore(spelling);
  };

  for (const form of [text, ...candidates]) addForm(form);

  if (out.length === 0) {
    const chars = [...text];
    for (let n = chars.length - 1; n >= 2 && out.length === 0; n--) addForm(chars.slice(0, n).join(''));
  }

  if (ja) {
    let kanjiCount = 0;
    for (const c of new Set([...text].filter((ch) => HAN.test(ch)))) {
      const k = d.kanji.get(c);
      if (!k || kanjiCount >= MAX_KANJI) continue;
      kanjiCount++;
      add(kanjiEntry(k));
    }
  }
  return out;
}
