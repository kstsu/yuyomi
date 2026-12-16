import { describe, expect, it, vi } from 'vitest';
import jaVocab from '../data/ja/vocab.json';
import jaKanji from '../data/ja/kanji.json';
import koVocab from '../data/ko/vocab.json';
import { hasBuiltInCard, listsHave } from './builtInCards';

describe('listsHave', () => {
  it('finds the built-in Japanese words and kanji', () => {
    expect(listsHave(jaVocab, jaKanji, 'v:v5-1')).toBe(true);
    expect(listsHave(jaVocab, jaKanji, 'k:日')).toBe(true);
  });

  it('finds the built-in Korean words', () => {
    expect(listsHave(koVocab, [], 'v:k1-0')).toBe(true);
  });

  it('rejects well-formed ids that are not in the lists', () => {
    expect(listsHave(jaVocab, jaKanji, 'v:v9-99999')).toBe(false);
    expect(listsHave(jaVocab, jaKanji, 'k:鬱')).toBe(false);
    expect(listsHave(jaVocab, jaKanji, 'v:k1-0')).toBe(false);
    expect(listsHave(koVocab, [], 'v:k9-99999')).toBe(false);
    expect(listsHave(koVocab, [], 'v:v5-1')).toBe(false);
  });

  it('matches nothing in lists of an unexpected shape', () => {
    expect(listsHave(null, {}, 'v:v5-1')).toBe(false);
    expect(listsHave([null, 1, { id: 5 }, { k: ['日'] }], [{ k: 7 }], 'v:5')).toBe(false);
  });
});

describe('hasBuiltInCard', () => {
  it('reads the Japanese word and kanji lists and checks the id', async () => {
    const load = vi.fn((url: string) => Promise.resolve(url.includes('kanji') ? [{ k: '日' }] : [{ id: 'v5-1' }]));
    expect(await hasBuiltInCard('ja', 'k:日', load)).toBe(true);
    expect(await hasBuiltInCard('ja', 'v:v5-1', load)).toBe(true);
    expect(await hasBuiltInCard('ja', 'v:v5-2', load)).toBe(false);
    expect(load).toHaveBeenCalledTimes(6);
  });

  it('reads only the word list for Korean', async () => {
    const load = vi.fn(() => Promise.resolve([{ id: 'k1-7' }]));
    expect(await hasBuiltInCard('ko', 'v:k1-7', load)).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('rejects when a list cannot be read', async () => {
    await expect(hasBuiltInCard('ko', 'v:k1-7', () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
  });
});
