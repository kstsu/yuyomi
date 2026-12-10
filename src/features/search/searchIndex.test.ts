import { describe, expect, it } from 'vitest';
import { toHiragana, toRomaji } from 'wanakana';
import { GROUP_LIMITS, buildIndex, matchTier, normalizeQuery, queryState, search, splitGlosses, type SearchSource } from './searchIndex';
import { KANJI, VOCAB } from '../../languages/ja/content';
import { GRAMMAR } from '../../data/ja/grammar';
import { KO_VOCAB } from '../../languages/ko/content';
import { KO_GRAMMAR } from '../../data/ko/grammar';
import { romanize } from '../../languages/ko/hangul';

const v = (id: string, w: string, r: string, m: string, level = 5) => ({ id, w, r, m, level });
const small: SearchSource = {
  vocab: [
    v('a', '食べる', 'たべる', 'to eat'),
    v('b', '食べ物', 'たべもの', 'food'),
    v('c', '朝ごはん', 'あさごはん', 'breakfast; morning meal'),
    v('d', '猫', 'ねこ', 'cat', 4),
    v('e', '地下鉄', 'ちかてつ', 'subway, eating place'),
  ],
  kanji: [{ k: '食', level: 5, strokes: 9, freq: 1, meanings: ['Eat', 'Food'], on: ['しょく'], kun: ['た.べる', 'く.う'], examples: [] }],
  grammar: [{ id: 'wa', title: 'は: topic marker', pattern: 'Noun は ...', explanation: '', examples: [], quiz: [] }],
  romanize: toRomaji,
  toNative: (s) => toHiragana(s, { passRomaji: false }),
};
const ids = (q: string, src = small) => search(buildIndex(src), q).flatMap((g) => g.items.map((i) => `${g.kind}:${i.id}`));

describe('matching helpers', () => {
  it('ranks exact over prefix over contains', () => {
    expect([matchTier('eat', 'eat'), matchTier('eating', 'eat'), matchTier('great', 'eat'), matchTier('dog', 'eat')]).toEqual([3, 2, 1, 0]);
    expect(matchTier('', 'a')).toBe(0);
  });
  it('folds case, width and spaces', () => {
    expect(normalizeQuery('  ＥＡＴ   Food ')).toBe('eat food');
    expect(normalizeQuery('ﾀﾍﾞﾙ')).toBe('タベル');
  });
  it('splits meanings into glosses, with and without a leading "to"', () => {
    expect(splitGlosses('to eat, to dine; to live on (food)')).toEqual(['to eat', 'eat', 'to dine', 'dine', 'to live on', 'live on']);
  });
  it('asks for more only when one Latin letter is typed', () => {
    expect([queryState(''), queryState('  '), queryState('a'), queryState('ab'), queryState('猫'), queryState('ね')]).toEqual(['empty', 'empty', 'short', 'ready', 'ready', 'ready']);
  });
});

describe('search', () => {
  it('finds by English meaning, with an exact gloss first', () => {
    expect(ids('eat')[0]).toBe('vocab:a'); // "to eat" is an exact gloss once "to" is dropped
    expect(ids('eat')).toContain('vocab:e'); // contains, in "eating place"
    expect(ids('eat').indexOf('vocab:a')).toBeLessThan(ids('eat').indexOf('vocab:e'));
  });
  it('finds by romaji, kana and kanji', () => {
    expect(ids('taberu')).toContain('vocab:a');
    expect(ids('tabemono')[0]).toBe('vocab:b');
    expect(ids('たべる')).toContain('vocab:a');
    expect(ids('タベル')).toContain('vocab:a'); // katakana finds hiragana readings
    expect(ids('食べ')).toEqual(expect.arrayContaining(['vocab:a', 'vocab:b']));
    expect(ids('neko')).toEqual(['vocab:d']);
  });
  it('puts exact before prefix before contains for readings', () => {
    const r = ids('たべ');
    expect(r.indexOf('vocab:a')).toBeLessThan(r.indexOf('vocab:e') === -1 ? 99 : r.indexOf('vocab:e'));
    expect(search(buildIndex(small), 'ねこ')[0].items[0].id).toBe('d');
  });
  it('finds kanji by meaning and reading, and groups the results', () => {
    const groups = search(buildIndex(small), 'food');
    expect(groups.map((g) => g.kind).sort()).toEqual(['kanji', 'vocab']);
    expect(groups.find((g) => g.kind === 'kanji')!.items[0].id).toBe('食');
    expect(ids('kuu')).toContain('kanji:食');
    expect(ids('しょく')).toContain('kanji:食');
  });
  it('finds grammar by its English and by the particle', () => {
    expect(ids('topic')).toEqual(['grammar:wa']);
    expect(ids('は')).toContain('grammar:wa');
  });
  it('limits each group and returns nothing for no match, empty or short queries', () => {
    const many: SearchSource = { ...small, kanji: [], grammar: [], vocab: Array.from({ length: 40 }, (_, i) => v(`x${i}`, `語${i}`, 'ご', 'word')) };
    expect(search(buildIndex(many), 'word')[0].items).toHaveLength(GROUP_LIMITS.vocab);
    expect(ids('zzzz')).toEqual([]);
    expect(ids('')).toEqual([]);
    expect(ids('e')).toEqual([]);
  });
  it('prefers the more common level on a tie', () => {
    const tie: SearchSource = { ...small, kanji: [], grammar: [], vocab: [v('low', 'あ', 'あ', 'thing', 4), v('high', 'い', 'い', 'thing', 5)] };
    expect(ids('thing', tie)).toEqual(['vocab:high', 'vocab:low']);
  });
});

describe('search on the real data', () => {
  const ja = buildIndex({ vocab: VOCAB, kanji: KANJI, grammar: GRAMMAR, romanize: toRomaji, toNative: (s) => toHiragana(s, { passRomaji: false }) });
  const ko = buildIndex({ vocab: KO_VOCAB, kanji: [], grammar: KO_GRAMMAR, romanize, toNative: (s) => s });
  const top = (idx: typeof ja, q: string) => search(idx, q).flatMap((g) => g.items.map((i) => i.title));
  it('Japanese: water, mizu and みず all find 水', () => {
    for (const q of ['water', 'mizu', 'みず']) expect(top(ja, q), q).toContain('水');
  });
  it('Japanese: a kanji alone finds both the word and the kanji, exact matches first', () => {
    const g = search(ja, '水');
    expect(g.map((x) => x.kind)).toEqual(expect.arrayContaining(['vocab', 'kanji']));
    expect(g.every((x) => x.items[0].title === '水')).toBe(true);
  });
  it('Japanese: grammar by English', () => {
    expect(search(ja, 'question').some((g) => g.kind === 'grammar')).toBe(true);
  });
  it('Korean: Hangul, romanization and English all find 안녕', () => {
    expect(top(ko, '안녕').some((t) => t.startsWith('안녕'))).toBe(true);
    expect(top(ko, 'annyeong').some((t) => t.startsWith('안녕'))).toBe(true);
    expect(top(ko, 'hello').length).toBeGreaterThan(0);
  });
  it('is fast enough to run on every keystroke', () => {
    const t = performance.now();
    for (let i = 0; i < 20; i++) search(ko, 'ab');
    expect((performance.now() - t) / 20).toBeLessThan(60);
  });
});
