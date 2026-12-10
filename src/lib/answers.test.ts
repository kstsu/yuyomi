import { describe, expect, it } from 'vitest';
import { matchAnswer, normalizeAnswer } from './answers';

describe('normalizeAnswer', () => {
  it('turns katakana into hiragana but keeps the long vowel mark', () => {
    expect(normalizeAnswer('コーヒー', 'ja')).toBe('こーひー');
  });

  it('turns leftover romaji into hiragana', () => {
    expect(normalizeAnswer('tabemasu', 'ja')).toBe('たべます');
  });

  it('drops spaces, full-width spaces and punctuation', () => {
    expect(normalizeAnswer(' たべ　ます。 ', 'ja')).toBe('たべます');
    expect(normalizeAnswer(' 안 먹어요. ', 'ko')).toBe('안먹어요');
  });

  it('composes decomposed Hangul (NFC)', () => {
    const decomposed = '한글'.normalize('NFD');
    expect(decomposed).not.toBe('한글');
    expect(normalizeAnswer(decomposed, 'ko')).toBe('한글');
  });

  it('widens half-width katakana (NFKC)', () => {
    expect(normalizeAnswer('ﾃﾚﾋﾞ', 'ja')).toBe('てれび');
  });
});

describe('matchAnswer', () => {
  it('accepts the kana reading, the written form and katakana for Japanese', () => {
    const accepted = ['食べて', 'たべて'];
    expect(matchAnswer('たべて', accepted, 'ja')).toBe('exact');
    expect(matchAnswer('食べて', accepted, 'ja')).toBe('exact');
    expect(matchAnswer('タベテ', accepted, 'ja')).toBe('exact');
    expect(matchAnswer('tabete', accepted, 'ja')).toBe('exact');
  });

  it('rejects a different Japanese form', () => {
    expect(matchAnswer('たべた', ['食べて', 'たべて'], 'ja')).toBe('wrong');
  });

  it('accepts a long vowel written out as a sound match', () => {
    expect(matchAnswer('こおひい', ['コーヒー'], 'ja')).toBe('sound');
  });

  it('accepts Korean with or without the space', () => {
    expect(matchAnswer('안먹어요', ['안 먹어요'], 'ko')).toBe('exact');
  });

  it('calls a romanization-shaped spelling a sound match', () => {
    expect(matchAnswer('머거요', ['먹어요'], 'ko')).toBe('sound');
    expect(matchAnswer('드러요', ['들어요'], 'ko')).toBe('sound');
  });

  it('rejects a Korean answer that sounds different', () => {
    expect(matchAnswer('먹아요', ['먹어요'], 'ko')).toBe('wrong');
  });

  it('treats an empty answer as wrong', () => {
    expect(matchAnswer('  ', ['먹어요'], 'ko')).toBe('wrong');
    expect(matchAnswer('', ['たべて'], 'ja')).toBe('wrong');
  });
});
