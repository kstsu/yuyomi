import { describe, it, expect } from 'vitest';
import { levenshtein, scorePronunciation as score, diffUnits } from './scoring';
import { normalizeKana, toMorae } from '../languages/ja/normalize';
import { allKana, romajiMatches } from '../languages/ja/kana';

const JA = { normalize: normalizeKana, toUnits: toMorae };
const scorePronunciation = (t: string, h: string, alts: string[] = []) => score(JA, t, h, alts);

describe('kana normalization', () => {
  it('converts katakana and romaji to hiragana, strips punctuation', () => {
    expect(normalizeKana('カタカナ')).toBe('かたかな');
    expect(normalizeKana('konnichiwa')).toBe('こんにちわ');
    expect(normalizeKana('こんにちは。')).toBe('こんにちは');
    expect(normalizeKana(' すし、 です! ')).toBe('すしです');
  });
  it('expands the long vowel mark', () => {
    expect(normalizeKana('ラーメン')).toBe('らあめん');
    expect(normalizeKana('コーヒー')).toBe('こおひい');
  });
  it('groups small kana into morae', () => {
    expect(toMorae('きょうは')).toEqual(['きょ', 'う', 'は']);
  });
});

describe('scoring', () => {
  it('levenshtein basics', () => {
    expect(levenshtein([...'abc'], [...'abc'])).toBe(0);
    expect(levenshtein([...'abc'], [...'abd'])).toBe(1);
    expect(levenshtein([], [...'ab'])).toBe(2);
  });
  it('perfect match scores 100', () => {
    expect(scorePronunciation('ねこ', 'ねこ').score).toBe(100);
    expect(scorePronunciation('ねこ', 'ネコ。').score).toBe(100);
  });
  it('maps a kanji transcript to the reading via alternatives', () => {
    expect(scorePronunciation('ねこ', '猫', ['猫']).score).toBe(100);
  });
  it('partial match gives partial score and marks the wrong mora', () => {
    const r = scorePronunciation('さかな', 'さかま');
    expect(r.score).toBe(67);
    expect(r.diff.map((d) => d.status)).toEqual(['ok', 'ok', 'wrong']);
  });
  it('marks missing morae', () => {
    const d = diffUnits(['が', 'っ', 'こ', 'う'], ['が', 'こ', 'う']);
    expect(d.map((x) => x.status)).toEqual(['ok', 'missing', 'ok', 'ok']);
  });
  it('empty transcript scores 0', () => {
    expect(scorePronunciation('みず', '').score).toBe(0);
  });
});

describe('kana tables', () => {
  it('has 46 basic hiragana and katakana equivalents', () => {
    expect(allKana('hiragana').filter((k) => k.group === 'basic')).toHaveLength(46);
    const kata = allKana('katakana');
    expect(kata.find((k) => k.romaji === 'shi')?.kana).toBe('シ');
    expect(kata.find((k) => k.romaji === 'kya')?.kana).toBe('キャ');
  });
  it('accepts romaji aliases', () => {
    expect(romajiMatches('shi', 'si')).toBe(true);
    expect(romajiMatches('shi', 'SHI ')).toBe(true);
    expect(romajiMatches('ka', 'ga')).toBe(false);
  });
});
