import { describe, expect, it } from 'vitest';
import { answerOptions, listeningMistake, listeningPool, shuffle, type ListenItem } from './quiz';
import type { Vocab } from '../../lib/types';

const v = (w: string, r: string, m: string, ex?: Vocab['ex']): Vocab => ({ id: w, w, r, m, level: 5, ...(ex ? { ex } : {}) });
const VOCAB = [v('猫', 'ねこ', 'cat'), v('誕生日', 'たんじょうび', 'birthday', { s: '誕生日です。', r: 'たんじょうびです。', en: 'It is my birthday.' })];
const LANG = { id: 'ja' as const, grammar: [], vocab: VOCAB, vocabFor: () => VOCAB };
const item = (answer: string): ListenItem => ({ audio: answer, display: answer, reading: answer, answer });

describe('listening pool', () => {
  it('speaks the reading and answers with the meaning', () => {
    expect(listeningPool(LANG, 'beginner', 'meaning')).toEqual([
      { audio: 'ねこ', display: '猫', reading: 'ねこ', answer: 'cat' },
      { audio: 'たんじょうび', display: '誕生日', reading: 'たんじょうび', answer: 'birthday' },
    ]);
  });
  it('keeps only short words for typing', () => {
    expect(listeningPool(LANG, 'beginner', 'type').map((i) => i.display)).toEqual(['猫']);
  });
  it('uses example sentences for the sentence exercise', () => {
    expect(listeningPool(LANG, 'beginner', 'sentence')).toEqual([{ audio: 'たんじょうびです。', display: '誕生日です。', reading: 'たんじょうびです。', answer: 'It is my birthday.' }]);
  });
});

describe('answer options', () => {
  it('has the right answer once and up to three distinct others', () => {
    const pool = ['a', 'b', 'b', 'c', 'd', 'e'].map(item);
    const opts = answerOptions(pool[0], pool, () => 0.3);
    expect(opts).toHaveLength(4);
    expect(new Set(opts).size).toBe(4);
    expect(opts.filter((o) => o === 'a')).toHaveLength(1);
  });
  it('works with a tiny pool', () => {
    expect(answerOptions(item('a'), [item('a')], () => 0)).toEqual(['a']);
  });
  it('shuffles with the given random source, keeping every element', () => {
    expect(shuffle([1, 2, 3], () => 0).sort()).toEqual([1, 2, 3]);
    expect(shuffle([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });
});

describe('listening mistakes', () => {
  it('notes what was asked and the answer for each exercise', () => {
    const it1 = { audio: 'ねこ', display: '猫', reading: 'ねこ', answer: 'cat' };
    expect(listeningMistake(it1, 'meaning', 'dog')).toEqual({ source: 'listening', item: '猫', reading: 'ねこ', answer: 'cat', given: 'dog', note: 'Pick the meaning' });
    expect(listeningMistake(it1, 'type', '  ')).toMatchObject({ answer: 'ねこ', given: undefined, note: 'Type what you hear' });
    expect(listeningMistake(it1, 'sentence', 'x').note).toBe('Sentence: cat');
  });
});
