import kanjiData from '../../data/ja/kanji.json';
import vocabData from '../../data/ja/vocab.json';
import type { Kanji, Level, Vocab } from '../../lib/types';

export const KANJI = kanjiData as Kanji[];
/** Words with hand-written example sentences are the most common ones, so they are introduced first. */
export const VOCAB = (vocabData as Vocab[]).slice().sort((a, b) => b.level - a.level || Number(!!b.ex) - Number(!!a.ex));

/** JLPT levels (5 = N5 … 1 = N1) for a learner level. We ship N5 + N4 data. */
export function jlptLevelsFor(level: Level): number[] {
  if (level === 'beginner') return [5];
  if (level === 'intermediate') return [5, 4, 3];
  return [5, 4, 3, 2, 1];
}

export const vocabFor = (level: Level): Vocab[] => VOCAB.filter((v) => jlptLevelsFor(level).includes(v.level));
export const kanjiFor = (level: Level): Kanji[] => KANJI.filter((k) => jlptLevelsFor(level).includes(k.level));

export const vocabCardId = (v: Vocab) => `v:${v.id}`;
export const kanjiCardId = (k: Kanji) => `k:${k.k}`;

export const vocabById = new Map(VOCAB.map((v) => [vocabCardId(v), v]));
export const kanjiById = new Map(KANJI.map((k) => [kanjiCardId(k), k]));

/** KANJIDIC kun readings use "." for okurigana: ひと.つ → ひと(つ). */
export function formatKun(r: string): string {
  return r.replace(/\.(.+)$/, '($1)');
}

/** The kana reading to speak / compare for a kanji (first kun word, else first on). */
export function kanjiSpeakReading(k: Kanji): string {
  const kun = k.kun.find((r) => !r.startsWith('-') && !r.endsWith('-'));
  return (kun ?? k.on[0] ?? k.k).replace('.', '').replace(/-/g, '');
}

export const GREETINGS: { w: string; r: string; m: string }[] = [
  { w: 'おはようございます', r: 'おはようございます', m: 'Good morning (polite)' },
  { w: 'こんにちは', r: 'こんにちは', m: 'Hello / Good afternoon' },
  { w: 'こんばんは', r: 'こんばんは', m: 'Good evening' },
  { w: 'さようなら', r: 'さようなら', m: 'Goodbye' },
  { w: 'おやすみなさい', r: 'おやすみなさい', m: 'Good night' },
  { w: 'ありがとうございます', r: 'ありがとうございます', m: 'Thank you (polite)' },
  { w: 'すみません', r: 'すみません', m: 'Excuse me / I\'m sorry' },
  { w: 'はじめまして', r: 'はじめまして', m: 'Nice to meet you (first meeting)' },
  { w: 'よろしくおねがいします', r: 'よろしくおねがいします', m: 'Please treat me well / Nice to meet you' },
  { w: 'いただきます', r: 'いただきます', m: 'Said before eating' },
  { w: 'ごちそうさまでした', r: 'ごちそうさまでした', m: 'Said after eating' },
  { w: 'はい', r: 'はい', m: 'Yes' },
  { w: 'いいえ', r: 'いいえ', m: 'No' },
  { w: 'おねがいします', r: 'おねがいします', m: 'Please (when requesting)' },
];
