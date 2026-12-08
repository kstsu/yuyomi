import { describe, expect, it } from 'vitest';
import { buildDictionary, lookUp, MAX_RESULTS, toHiragana } from './lookup';
import type { Kanji, Vocab } from '../lib/types';

const ja: Vocab[] = [
  { id: 'v5-1', w: '食べる', r: 'たべる', m: 'to eat', level: 5 },
  { id: 'v5-2', w: '橋', r: 'はし', m: 'bridge', level: 5 },
  { id: 'v5-3', w: '箸', r: 'はし', m: 'chopsticks', level: 5 },
  { id: 'v5-4', w: 'テレビ', r: 'テレビ', m: 'television', level: 5 },
  { id: 'v4-1', w: '日本', r: 'にほん', m: 'Japan', level: 4 },
  { id: 'v5-5', w: '本', r: 'ほん', m: 'book', level: 5 },
];
const kanji: Kanji[] = [
  { k: '日', level: 5, strokes: 4, freq: 1, meanings: ['Day', 'Sun'], on: ['にち', 'じつ'], kun: ['ひ', '-び'], examples: [] },
  { k: '本', level: 5, strokes: 5, freq: 10, meanings: ['Book', 'Origin'], on: ['ほん'], kun: ['もと'], examples: [] },
];
const ko: Vocab[] = [
  { id: 'k1-1', w: '먹다', r: '먹다', m: 'to eat', level: 1 },
  { id: 'k1-2', w: '학교', r: '학교', m: 'school', level: 1 },
  { id: 'k3-1', w: '경제', r: '경제', m: 'economy', level: 3 },
];
const jaDict = buildDictionary('ja', ja, kanji);
const koDict = buildDictionary('ko', ko);
const ids = (es: { cardId: string }[]) => es.map((e) => e.cardId);

describe('lookUp (Japanese)', () => {
  it('finds the word as selected, with reading, meaning and level', () => {
    expect(lookUp(jaDict, '食べる', [])).toEqual([
      { cardId: 'v:v5-1', kind: 'word', word: '食べる', reading: 'たべる', meaning: 'to eat', level: 'JLPT N5', speak: 'たべる', speakKey: '食べる' },
    ]);
  });

  it('uses the dictionary forms for inflected words', () => {
    expect(ids(lookUp(jaDict, '食べました', ['食べます', '食べる']))).toEqual(['v:v5-1']);
  });

  it('matches kana by reading, also across hiragana and katakana', () => {
    expect(ids(lookUp(jaDict, 'はし', []))).toEqual(['v:v5-2', 'v:v5-3']);
    expect(ids(lookUp(jaDict, 'てれび', []))).toEqual(['v:v5-4']);
    expect(ids(lookUp(jaDict, 'ハシ', []))).toEqual(['v:v5-2', 'v:v5-3']);
  });

  it('falls back to the longest known word at the start, then lists the kanji', () => {
    expect(ids(lookUp(jaDict, '日本の本', []))).toEqual(['v:v4-1', 'k:日', 'k:本']);
    expect(lookUp(jaDict, '日', [])[0]).toMatchObject({ kind: 'kanji', reading: 'ひ、にち、じつ', meaning: 'Day, Sun', level: 'JLPT N5 kanji', speak: 'ひ' });
  });

  it('returns nothing for text it does not know', () => {
    expect(lookUp(jaDict, 'こんぴゅーた', [])).toEqual([]);
  });
});

describe('lookUp (Korean)', () => {
  it('finds words and their dictionary forms, with TOPIK levels and no separate reading', () => {
    expect(lookUp(koDict, '먹었어요', ['먹다'])).toEqual([
      { cardId: 'v:k1-1', kind: 'word', word: '먹다', reading: '', meaning: 'to eat', level: 'TOPIK 1-2', speak: '먹다' },
    ]);
    expect(lookUp(koDict, '경제', [])[0]?.level).toBe('TOPIK 3-4');
    expect(ids(lookUp(koDict, '학교에서', ['학교']))).toEqual(['v:k1-2']);
  });
});

it('never returns more than a handful of results or duplicates', () => {
  const many = Array.from({ length: 20 }, (_, i): Vocab => ({ id: `v5-${100 + i}`, w: `語${i}`, r: 'ご', m: 'x', level: 5 }));
  const d = buildDictionary('ja', many);
  const res = lookUp(d, 'ご', ['ご', 'ゴ']);
  expect(res).toHaveLength(MAX_RESULTS);
  expect(new Set(ids(res)).size).toBe(MAX_RESULTS);
});

it('folds katakana to hiragana', () => {
  expect(toHiragana('ラーメン')).toBe('らーめん');
});
