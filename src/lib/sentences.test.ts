import { describe, expect, it } from 'vitest';
import { exampleSentences, pickSentence, sentenceLength, sentenceTarget, type Sentence } from './sentences';
import type { Vocab } from './types';
import type { GrammarLesson } from '../languages/types';

const lesson = (examples: GrammarLesson['examples']): GrammarLesson => ({ id: 'g', title: 'G', pattern: '', explanation: '', examples, quiz: [] });
const VOCAB: Vocab[] = [
  { id: 'v1', w: '会う', r: 'あう', m: 'to meet', level: 5, ex: { s: '駅で友達に会います。', r: 'えきでともだちにあいます。', en: 'I meet a friend at the station.' } },
  { id: 'v2', w: '青い', r: 'あおい', m: 'blue', level: 5 },
];
const GRAMMAR = [lesson([
  { ja: 'これは ほんです。', r: 'kore wa hon desu.', en: 'This is a book.' },
  { ja: '駅で友達に会います。', r: 'eki de...', en: 'duplicate of a vocabulary example' },
])];

describe('example sentences', () => {
  it('takes vocabulary examples (with their kana reading) and grammar examples, once each', () => {
    const out = exampleSentences({ id: 'ja', grammar: GRAMMAR }, VOCAB);
    expect(out).toEqual([
      { text: '駅で友達に会います。', reading: 'えきでともだちにあいます。', audio: 'えきでともだちにあいます。', en: 'I meet a friend at the station.', word: '会う' },
      { text: 'これは ほんです。', reading: 'これは ほんです。', audio: 'これは ほんです。', en: 'This is a book.' },
    ]);
  });

  it('never uses grammar romanization as a reading', () => {
    const out = exampleSentences({ id: 'ko', grammar: [lesson([{ ja: '저는 학생이에요.', r: 'jeoneun haksaengieyo.', en: 'I am a student.' }])] }, []);
    expect(out[0].reading).toBe('저는 학생이에요.');
  });

  it('speaks Korean examples as written', () => {
    const ko: Vocab = { id: 'k', w: '아', r: '아', m: 'ah', level: 1, ex: { s: '아, 이제 알겠어요.', r: '아, 이제 알겠어요.', en: 'Ah, now I understand.' } };
    expect(exampleSentences({ id: 'ko', grammar: [] }, [ko])[0].audio).toBe('아, 이제 알겠어요.');
  });
});

describe('picking a sentence to say', () => {
  const s = (text: string, word?: string): Sentence => ({ text, reading: text, audio: text, en: '', ...(word ? { word } : {}) });
  const pool = [s('ながい ながい ぶんです。'), s('みじかい。'), s('とても ながい ぶんしょうです。', '長い'), s('はい。')];

  it('counts characters without spaces and punctuation', () => {
    expect(sentenceLength(s('これは ほん、です。'))).toBe(7);
  });

  it('prefers a sentence written for a word just studied', () => {
    expect(pickSentence(pool, ['長い'], () => 0.99)?.text).toBe('とても ながい ぶんしょうです。');
  });

  it('otherwise picks from the shorter half', () => {
    const picks = new Set([0, 0.49, 0.5, 0.99].map((r) => pickSentence(pool, [], () => r)?.text));
    expect(picks).toEqual(new Set(['はい。', 'みじかい。']));
  });

  it('returns null for an empty pool', () => {
    expect(pickSentence([], ['x'], () => 0)).toBeNull();
  });

  it('scores a sentence against its reading and accepts the written form', () => {
    expect(sentenceTarget(exampleSentences({ id: 'ja', grammar: [] }, VOCAB)[0])).toEqual({
      text: '駅で友達に会います。', reading: 'えきでともだちにあいます。', meaning: 'I meet a friend at the station.', alternatives: ['駅で友達に会います。'],
    });
  });
});
