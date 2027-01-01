import { describe, expect, it } from 'vitest';
import { buildDictionary, entryKey, lookUp, MAX_RESULTS, toHiragana, type Entry } from './lookup';
import jaMore from '../data/ja/lookup.tsv?raw';
import koMore from '../data/ko/lookup.tsv?raw';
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
const ids = (es: Entry[]) => es.map(entryKey);

describe('lookUp (Japanese)', () => {
  it('finds the word as selected, with reading, meaning and level', () => {
    expect(lookUp(jaDict, '食べる', [])).toEqual([
      { card: { id: 'v:v5-1', level: 'JLPT N5' }, word: '食べる', reading: 'たべる', meaning: 'to eat', speak: 'たべる', speakKey: '食べる' },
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
    expect(lookUp(jaDict, '日', [])[0]).toMatchObject({ card: { id: 'k:日', level: 'JLPT N5 kanji' }, reading: 'ひ、にち、じつ', meaning: 'Day, Sun', speak: 'ひ' });
  });

  it('returns nothing for text it does not know', () => {
    expect(lookUp(jaDict, 'こんぴゅーた', [])).toEqual([]);
  });
});

describe('lookUp (Korean)', () => {
  it('finds words and their dictionary forms, with TOPIK levels and no separate reading', () => {
    expect(lookUp(koDict, '먹었어요', ['먹다'])).toEqual([
      { card: { id: 'v:k1-1', level: 'TOPIK 1-2' }, word: '먹다', reading: '', meaning: 'to eat', speak: '먹다' },
    ]);
    expect(lookUp(koDict, '경제', [])[0]?.card?.level).toBe('TOPIK 3-4');
    expect(ids(lookUp(koDict, '학교에서', ['학교']))).toEqual(['v:k1-2']);
  });
});

describe('lookUp in the larger list', () => {
  const jaFull = buildDictionary('ja', ja, kanji, jaMore);
  const koFull = buildDictionary('ko', ko, [], koMore);

  it.each(['ありがとう', 'すみません', 'こんにちは', 'ごめんなさい', 'お願いします', '大丈夫', '魔法', '運命', 'スマホ', '推し', 'です'])('knows %s', (word) => {
    expect(lookUp(jaFull, word, []).some((e) => !e.card && e.meaning)).toBe(true);
  });

  it.each(['감사합니다', '안녕하세요', '대박', '화이팅', '파이팅'])('knows %s', (word) => {
    expect(lookUp(koFull, word, []).some((e) => !e.card && e.meaning)).toBe(true);
  });

  it('gives a word without a card its reading, meaning and audio', () => {
    expect(lookUp(jaFull, '魔法', [])).toEqual([
      { word: '魔法', reading: 'まほう', meaning: 'magic, witchcraft, sorcery', speak: 'まほう', speakKey: '魔法' },
    ]);
  });

  it('shows course words first and does not repeat them', () => {
    const found = lookUp(jaFull, 'はし', []);
    expect(ids(found).slice(0, 2)).toEqual(['v:v5-2', 'v:v5-3']);
    expect(found.filter((e) => e.word === '橋')).toHaveLength(1);
    expect(found.map((e) => e.word)).toContain('端');
  });

  it('finds other spellings, katakana, dictionary forms and the start of a longer text', () => {
    expect(lookUp(jaFull, '有難う', [])[0].word).toBe('ありがとう');
    expect(lookUp(jaFull, 'すまほ', [])[0].word).toBe('スマホ');
    expect(lookUp(jaFull, '戦いました', ['戦います', '戦う'])[0].word).toBe('戦う');
    expect(lookUp(jaFull, '魔法を使う', [])[0].word).toBe('魔法');
  });

  it('matches whole spellings only, never part of a word or of a meaning', () => {
    const d = buildDictionary('ja', [], [], '魔法使い\tまほうつかい\twizard 魔法\n');
    expect(lookUp(d, '魔法', [])).toEqual([]);
    expect(lookUp(d, '魔法使い', [])).toHaveLength(1);
  });

  it.each([['ja', jaMore, 3], ['ko', koMore, 2]] as const)('every %s line has all its fields', (_, text, min) => {
    expect(text.endsWith('\n')).toBe(true);
    const bad = text.slice(0, -1).split('\n').filter((l) => { const f = l.split('\t'); return f.length < min || f.some((x) => !x.trim()); });
    expect(bad).toEqual([]);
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
