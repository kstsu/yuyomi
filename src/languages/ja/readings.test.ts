import { describe, expect, it } from 'vitest';
import { alignReading, readTranscript, wordReadingPairs } from './readings';
import { normalizeKana, toMorae } from './normalize';
import { scorePronunciation } from '../../lib/scoring';

describe('aligning kanji with their reading', () => {
  it('finds the reading of each kanji run from the kana around it', () => {
    expect(alignReading('駅で友達に会います。', 'えきでともだちにあいます。')).toEqual([['駅', 'えき'], ['友達', 'ともだち'], ['会', 'あ']]);
  });
  it('handles a word that is all kanji, and katakana around kanji', () => {
    expect(alignReading('学生', 'がくせい')).toEqual([['学生', 'がくせい']]);
    expect(alignReading('テレビを見る', 'てれびをみる')).toEqual([['見', 'み']]);
  });
  it('gives nothing for kana-only text or a reading that does not fit', () => {
    expect(alignReading('これは ほんです。', 'これは ほんです。')).toEqual([]);
    expect(alignReading('駅で会う', 'えきにあう')).toEqual([]);
  });
});

describe('dictionary word pairs', () => {
  it('adds the stem of a word whose ending changes', () => {
    expect(wordReadingPairs('食べる', 'たべる')).toEqual([['食べる', 'たべる'], ['食べ', 'たべ']]);
  });
  it('adds the noun of a する verb and compound kanji inside a word', () => {
    expect(wordReadingPairs('勉強する', 'べんきょうする')).toContainEqual(['勉強', 'べんきょう']);
    // 時 alone is too ambiguous to keep; 学生 is kept.
    expect(wordReadingPairs('学生の時', 'がくせいのとき')).toEqual([['学生の時', 'がくせいのとき'], ['学生', 'がくせい']]);
    expect(wordReadingPairs('学生', 'がくせい')).toEqual([['学生', 'がくせい']]);
  });
  it('ignores kana-only words', () => {
    expect(wordReadingPairs('これ', 'これ')).toEqual([]);
  });
});

describe('reading a transcript', () => {
  const JA = { normalize: normalizeKana, toUnits: toMorae };

  it('turns kanji into kana, target pairs first and longer forms first', () => {
    const target = alignReading('私は学生です', 'わたしはがくせいです');
    expect(readTranscript('私は学生です。', target)).toBe('わたしはがくせいです。');
    // 生 alone would read せい, but 学生 is longer and wins.
    expect(readTranscript('学生', [['生', 'なま'], ['学生', 'がくせい']])).toBe('がくせい');
  });

  it('uses the vocabulary when the target is written in kana', () => {
    const vocab = [...wordReadingPairs('私', 'わたし'), ...wordReadingPairs('学生', 'がくせい')];
    const heard = readTranscript('私は学生です。', [], vocab);
    expect(scorePronunciation(JA, 'わたしは がくせいです。', heard).score).toBe(100);
  });

  it('makes a correct kanji transcript of a sentence score full marks where it scored poorly before', () => {
    const reading = 'えきでともだちにあいます。';
    const transcript = '駅で友達に会います';
    expect(scorePronunciation(JA, reading, transcript).score).toBeLessThan(60);
    const heard = readTranscript(transcript, alignReading('駅で友達に会います。', reading));
    expect(scorePronunciation(JA, reading, heard).score).toBe(100);
  });

  it('leaves unknown kanji alone, so they still count as different', () => {
    expect(readTranscript('猫です', [['犬', 'いぬ']])).toBe('猫です');
  });
});

describe('the Japanese config', () => {
  it('reads a kanji transcript of a kana sentence with the vocabulary, so the right answer scores 100', async () => {
    const { japanese } = await import('./index');
    const target = { text: 'わたしは がくせいです。', reading: 'わたしは がくせいです。' };
    const heard = japanese.readTranscript?.('私は学生です。', target) ?? '';
    expect(heard).toBe('わたしはがくせいです。');
    expect(scorePronunciation({ normalize: japanese.normalize, toUnits: japanese.toUnits }, target.reading, heard).score).toBe(100);
  }, 30_000); // loads the whole Japanese data chunk, which can be slow on a busy machine
});
