/**
 * Look up: matches the selected text (and the dictionary forms Rust derived from it) against the app's own word and
 * kanji lists. Pure, so it is tested without a window; the mini window loads the lists only while it is open.
 */
import type { Kanji, LangId, Vocab } from '../lib/types';
import { kanjiCardId, vocabCardId } from '../languages/cardIds';
import { kanjiSpeakReading } from '../languages/ja/kanjiReading';

export interface Entry {
  cardId: string;
  kind: 'word' | 'kanji';
  word: string;
  reading: string;
  meaning: string;
  level: string;
  speak: string;
  speakKey?: string;
}

export interface Dictionary {
  lang: LangId;
  /** Words by written form and by reading (katakana folded to hiragana). */
  byWord: Map<string, Vocab[]>;
  byReading: Map<string, Vocab[]>;
  kanji: Map<string, Kanji>;
}

/** Most results shown at once: the window is small. */
export const MAX_RESULTS = 6;
const MAX_KANJI = 4;

const HAN = /\p{Script=Han}/u;

/** カタカナ → かたかな, so ラーメン finds a word whose reading is written either way. */
export function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

const LEVELS: Record<LangId, (level: number) => string> = {
  ja: (n) => `JLPT N${n}`,
  ko: (n) => ({ 1: 'TOPIK 1-2', 3: 'TOPIK 3-4', 5: 'TOPIK 5-6' } as Record<number, string>)[n] ?? 'TOPIK',
};

function push<K>(map: Map<K, Vocab[]>, key: K, v: Vocab) {
  const list = map.get(key);
  if (list) list.push(v);
  else map.set(key, [v]);
}

export function buildDictionary(lang: LangId, vocab: Vocab[], kanji: Kanji[] = []): Dictionary {
  const byWord = new Map<string, Vocab[]>();
  const byReading = new Map<string, Vocab[]>();
  for (const v of vocab) {
    push(byWord, v.w, v);
    if (lang === 'ja') push(byReading, toHiragana(v.r), v);
  }
  return { lang, byWord, byReading, kanji: new Map(kanji.map((k) => [k.k, k])) };
}

function wordEntry(d: Dictionary, v: Vocab): Entry {
  const ja = d.lang === 'ja';
  return {
    cardId: vocabCardId(v), kind: 'word', word: v.w, reading: ja ? v.r : '', meaning: v.m, level: LEVELS[d.lang](v.level),
    speak: ja ? v.r : v.w, ...(ja ? { speakKey: v.w } : {}),
  };
}

function kanjiEntry(k: Kanji): Entry {
  const reading = kanjiSpeakReading(k);
  // Affix readings (-び, ひと-) only make sense next to another word, so the short list leaves them out.
  const whole = (r: string) => !r.startsWith('-') && !r.endsWith('-');
  const readings = [...k.kun.filter(whole).slice(0, 2).map((r) => r.replace('.', '')), ...k.on.filter(whole).slice(0, 2)].join('、');
  return {
    cardId: kanjiCardId(k), kind: 'kanji', word: k.k, reading: readings, meaning: k.meanings.slice(0, 4).join(', '),
    level: `JLPT N${k.level} kanji`, speak: reading, speakKey: reading,
  };
}

/**
 * Finds what the selection means, closest first: the text as selected, then its dictionary forms (食べました →
 * 食べる), then the longest known word it starts with (日本語の本 → 日本語), then (Japanese) each kanji in it.
 */
export function lookUp(d: Dictionary, text: string, candidates: readonly string[]): Entry[] {
  const out: Entry[] = [];
  const seen = new Set<string>();
  const add = (e: Entry) => {
    if (out.length < MAX_RESULTS && !seen.has(e.cardId)) { seen.add(e.cardId); out.push(e); }
  };
  const words = (form: string): Vocab[] => {
    const exact = d.byWord.get(form) ?? [];
    if (d.lang !== 'ja' || HAN.test(form)) return exact;
    return [...exact, ...(d.byReading.get(toHiragana(form)) ?? [])];
  };

  for (const form of [text, ...candidates]) for (const v of words(form)) add(wordEntry(d, v));

  if (out.length === 0) {
    const chars = [...text];
    for (let n = chars.length - 1; n >= 2 && out.length === 0; n--) {
      for (const v of d.byWord.get(chars.slice(0, n).join('')) ?? []) add(wordEntry(d, v));
    }
  }

  if (d.lang === 'ja') {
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
