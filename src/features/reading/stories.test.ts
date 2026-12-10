import { describe, expect, it } from 'vitest';
import { toRomaji } from 'wanakana';
import { emptyProgress } from '../../lib/defaults';
import type { LangProgress, StoredCard } from '../../lib/types';
import { romanize as koRomanize } from '../../languages/ko/hangul';
import {
  finishStory, harderLevel, isStudied, levelLabel, rankStories, readiness, romanizeSentence, rubyParts, spokenText,
  storyWordIds, type Story, type StorySentence,
} from './stories';

const card = (over: Partial<StoredCard> = {}): StoredCard => ({
  due: '2026-12-01T00:00:00.000Z', stability: 1, difficulty: 5, scheduled_days: 0, learning_steps: 0, reps: 0, lapses: 0, state: 0, ...over,
});

/** 私は毎朝起きます。 with three linked words. */
const SENTENCE: StorySentence = {
  s: '私は毎朝起きます。', en: 'I get up every morning.',
  tokens: [
    { t: '私', v: 'v5-713', r: 'わたし' }, { t: 'は' }, { t: '毎朝', v: 'v5-614', r: 'まいあさ' },
    { t: '起きます', v: 'v5-104', r: 'おきます' }, { t: '。' },
  ],
};
const story = (id: string, level: number, words: string[]): Story => ({
  id, level, en: id, title: [{ t: 'x' }],
  sentences: [{ s: words.join(''), en: '.', tokens: words.map((w) => ({ t: w, v: w })) }],
});

const withCards = (cards: Record<string, StoredCard>): LangProgress => ({ ...emptyProgress(), cards });

describe('isStudied', () => {
  it('counts a card once it has been reviewed or has graduated, not a card only added', () => {
    expect(isStudied(undefined)).toBe(false);
    expect(isStudied(card())).toBe(false);
    expect(isStudied(card({ reps: 1, state: 1 }))).toBe(true);
    expect(isStudied(card({ reps: 0, state: 2 }))).toBe(true);
  });
});

describe('readiness', () => {
  it('counts distinct words, title included, and rounds to whole percent', () => {
    const s: Story = { ...story('ja-a', 5, ['v5-1', 'v5-2', 'v5-1']), title: [{ t: '朝', v: 'v5-11', r: 'あさ' }] };
    expect(storyWordIds(s)).toEqual(['v5-11', 'v5-1', 'v5-2']);
    const r = readiness(s, { 'v:v5-1': card({ reps: 2, state: 2 }), 'v:v5-2': card() });
    expect(r).toEqual({ known: 1, total: 3, pct: 33 });
  });

  it('treats a story without linked words as fully readable', () => {
    expect(readiness(story('ja-b', 5, []), {}).pct).toBe(100);
  });
});

describe('rankStories', () => {
  const stories = [story('ja-hard', 4, ['v4-1', 'v4-2']), story('ja-one', 5, ['v5-1', 'v5-2']), story('ja-two', 5, ['v5-3', 'v5-4'])];

  it('puts the most readable first, then the easier level, then file order', () => {
    const p = withCards({ 'v:v5-3': card({ reps: 1, state: 2 }) });
    expect(rankStories('ja', stories, p).map((r) => r.story.id)).toEqual(['ja-two', 'ja-one', 'ja-hard']);
  });

  it('keeps read stories in place and marks them with the day', () => {
    const p: LangProgress = { ...emptyProgress(), read: { 'ja-hard': '2026-12-01' } };
    const ranked = rankStories('ja', stories, p);
    expect(ranked.map((r) => r.story.id)).toEqual(['ja-one', 'ja-two', 'ja-hard']);
    expect(ranked[2]!.read).toBe('2026-12-01');
    expect(ranked[0]).not.toHaveProperty('read');
  });

  it('orders Korean levels from grade A (1) to grade B (3)', () => {
    const ko = [story('ko-b', 3, ['k3-1']), story('ko-a', 1, ['k1-1'])];
    expect(rankStories('ko', ko, emptyProgress()).map((r) => r.story.id)).toEqual(['ko-a', 'ko-b']);
  });
});

describe('levels', () => {
  it('knows which level is harder in each language', () => {
    expect(harderLevel('ja', 5, 4)).toBe(4);
    expect(harderLevel('ja', 4, 5)).toBe(4);
    expect(harderLevel('ko', 1, 3)).toBe(3);
  });

  it('labels the first level Beginner and the next Intermediate', () => {
    expect(levelLabel('ja', 5)).toEqual({ name: 'Beginner', exam: 'N5' });
    expect(levelLabel('ja', 4)).toEqual({ name: 'Intermediate', exam: 'N4' });
    expect(levelLabel('ko', 1)).toEqual({ name: 'Beginner', exam: 'TOPIK 1-2' });
    expect(levelLabel('ko', 3)).toEqual({ name: 'Intermediate', exam: 'TOPIK 3-4' });
  });
});

describe('rubyParts', () => {
  it.each([
    ['食べます', 'たべます', [{ text: '食', rt: 'た' }, { text: 'べます' }]],
    ['お弁当', 'おべんとう', [{ text: 'お' }, { text: '弁当', rt: 'べんとう' }]],
    ['朝', 'あさ', [{ text: '朝', rt: 'あさ' }]],
    ['お母さん', 'おかあさん', [{ text: 'お' }, { text: '母', rt: 'かあ' }, { text: 'さん' }]],
  ])('puts the reading of %s over the kanji only', (text, reading, parts) => {
    expect(rubyParts(text, reading)).toEqual(parts);
  });

  it('leaves kana-only and unread text alone', () => {
    expect(rubyParts('パン', undefined)).toEqual([{ text: 'パン' }]);
    expect(rubyParts('です', 'です')).toEqual([{ text: 'です' }]);
  });
});

describe('spoken text and romanization', () => {
  it('speaks Japanese from kana, so kanji are never misread', () => {
    expect(spokenText('ja', SENTENCE)).toBe('わたしはまいあさおきます。');
  });

  it('speaks Korean as written', () => {
    const ko: StorySentence = { s: '빵을 먹어요.', en: '', tokens: [{ t: '빵', v: 'k1-306' }, { t: '을' }, { t: ' ' }, { t: '먹어요', v: 'k1-345' }, { t: '.' }] };
    expect(spokenText('ko', ko)).toBe('빵을 먹어요.');
  });

  it('romanizes Japanese word by word and spells the particle は as wa', () => {
    expect(romanizeSentence('ja', SENTENCE, (r) => toRomaji(r))).toBe('watashi wa maiasa okimasu.');
  });

  it('keeps quotes and commas next to their words', () => {
    const s: StorySentence = { s: '「タマ」と、言いました。', en: '', tokens: [{ t: '「' }, { t: 'タマ' }, { t: '」' }, { t: 'と' }, { t: '、' }, { t: '言いました', v: 'v5-45', r: 'いいました' }, { t: '。' }] };
    expect(romanizeSentence('ja', s, (r) => toRomaji(r))).toBe('"tama" to, iimashita.');
  });

  it('romanizes a Korean sentence as a whole', () => {
    const s: StorySentence = { s: '빵을 먹어요.', en: '', tokens: [] };
    expect(romanizeSentence('ko', s, koRomanize)).toBe(koRomanize('빵을 먹어요.'));
    expect(koRomanize('빵을 먹어요.')).toMatch(/^ppang/);
  });
});

describe('finishStory', () => {
  it('records the day in the read record and counts one story in that day', () => {
    const p = finishStory(emptyProgress(), 'ja-morning', '2026-12-11');
    expect(p.read).toEqual({ 'ja-morning': '2026-12-11' });
    expect(p.activity['2026-12-11']).toMatchObject({ reading: 1, reviews: 0 });
  });

  it('adds to a day that already has study, and moves the read day forward on a re-read', () => {
    const before: LangProgress = {
      ...emptyProgress(),
      read: { 'ja-morning': '2026-12-01', 'ja-cat': '2026-12-02' },
      activity: { '2026-12-11': { reviews: 4, lessons: 0, pron: 0, seconds: 60, newCards: 1, writing: 0, reading: 1 } },
    };
    const p = finishStory(before, 'ja-morning', '2026-12-11');
    expect(p.read).toEqual({ 'ja-morning': '2026-12-11', 'ja-cat': '2026-12-02' });
    expect(p.activity['2026-12-11']).toMatchObject({ reviews: 4, seconds: 60, reading: 2 });
    expect(before.read!['ja-morning']).toBe('2026-12-01');
  });
});

describe('romanizing numbers', () => {
  it('joins a number to its counter, so small tsu and readings stay right', () => {
    const s: StorySentence = {
      s: '一本と十五分。', en: '',
      tokens: [{ t: '一', v: 'v5-56', r: 'いっ' }, { t: '本', v: 'v5-610', r: 'ぽん' }, { t: 'と' }, { t: '十', v: 'v5-313', r: 'じゅう' }, { t: '五', v: 'v5-242', r: 'ご' }, { t: '分', v: 'v5-589', r: 'ふん' }, { t: '。' }],
    };
    expect(romanizeSentence('ja', s, (r) => toRomaji(r))).toBe('ippon to juugofun.');
  });
});
