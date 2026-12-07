import { describe, expect, it } from 'vitest';
import { MISTAKES_CAP, addLearned, addMistake, findKnownWords, groupByDay, removeMistakes, usedWords, wordForms } from './notebook';
import { emptyDay } from './defaults';
import type { Mistake } from './types';

const miss = (item: string) => ({ source: 'quiz' as const, item, answer: 'a' });

describe('mistakes notebook', () => {
  it('adds new misses to the top', () => {
    let list: Mistake[] = [];
    list = addMistake(list, miss('か'), '2026-01-01');
    list = addMistake(list, miss('き'), '2026-01-02');
    expect(list.map((m) => m.item)).toEqual(['き', 'か']);
    expect(list[0]).toMatchObject({ id: 'quiz:き', date: '2026-01-02', count: 1 });
  });

  it('counts a repeated miss instead of listing it twice', () => {
    let list = addMistake([], miss('か'), '2026-01-01');
    list = addMistake(list, miss('き'), '2026-01-01');
    list = addMistake(list, { ...miss('か'), given: 'ga' }, '2026-01-03');
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ item: 'か', count: 2, date: '2026-01-03', given: 'ga' });
  });

  it('keeps the same item from different sources apart', () => {
    let list = addMistake([], miss('水'), '2026-01-01');
    list = addMistake(list, { source: 'listening', item: '水', answer: 'water' }, '2026-01-01');
    expect(list).toHaveLength(2);
  });

  it('is capped', () => {
    let list: Mistake[] = [];
    for (let i = 0; i < MISTAKES_CAP + 20; i++) list = addMistake(list, miss(`w${i}`), '2026-01-01');
    expect(list).toHaveLength(MISTAKES_CAP);
    expect(list[0].item).toBe(`w${MISTAKES_CAP + 19}`);
  });

  it('removes by id and groups by day, newest day first', () => {
    let list = addMistake([], miss('a'), '2026-01-01');
    list = addMistake(list, miss('b'), '2026-01-03');
    list = addMistake(list, miss('c'), '2026-01-01');
    expect(groupByDay(list).map(([d, ms]) => [d, ms.map((m) => m.item)])).toEqual([['2026-01-03', ['b']], ['2026-01-01', ['c', 'a']]]);
    expect(removeMistakes(list, ['quiz:b']).map((m) => m.item)).toEqual(['c', 'a']);
  });
});

describe('learned items per day', () => {
  it('deduplicates, keeps newest last and caps', () => {
    let d = addLearned(emptyDay(), ['日', '月']);
    d = addLearned(d, ['日', '']);
    expect(d.learned).toEqual(['月', '日']);
    d = addLearned(d, Array.from({ length: 50 }, (_, i) => `x${i}`));
    expect(d.learned).toHaveLength(40);
    expect(d.learned!.at(-1)).toBe('x49');
  });
});

describe('journal word highlighting', () => {
  it('finds stems of Japanese verbs and adjectives', () => {
    expect(wordForms('食べる', 'ja')).toEqual(['食べる', '食べ']);
    expect(wordForms('高い', 'ja')).toEqual(['高い', '高']);
    // A kana-only stem would match almost anything.
    expect(wordForms('いる', 'ja')).toEqual(['いる']);
    expect(wordForms('は', 'ja')).toEqual([]);
    expect(wordForms('水', 'ja')).toEqual(['水']);
  });

  it('finds stems of Korean verbs', () => {
    expect(wordForms('먹다', 'ko')).toEqual(['먹다']);
    expect(wordForms('공부하다', 'ko')).toEqual(['공부하다', '공부하', '공부']);
    expect(wordForms('勉強する', 'ja')).toEqual(['勉強する', '勉強す', '勉強']);
  });

  it('highlights the known words used in a sentence', () => {
    const segs = findKnownWords('毎朝、水を飲みます。', ['水', '飲む', '学校'], 'ja');
    expect(segs).toEqual([
      { text: '毎朝、' }, { text: '水', word: '水' }, { text: 'を' }, { text: '飲', word: '飲む' }, { text: 'みます。' },
    ]);
    expect(segs.map((s) => s.text).join('')).toBe('毎朝、水を飲みます。');
  });

  it('prefers the longer word and never overlaps', () => {
    const segs = findKnownWords('日本語を勉強します', ['日本', '日本語', '勉強する'], 'ja');
    expect(segs.filter((s) => s.word).map((s) => s.word)).toEqual(['日本語', '勉強する']);
  });

  it('lists distinct used words', () => {
    expect(usedWords('학교에서 공부해요. 학교가 좋아요.', ['학교', '공부하다', '친구'], 'ko')).toEqual(['학교', '공부하다']);
    expect(usedWords('', ['학교'], 'ko')).toEqual([]);
  });
});
