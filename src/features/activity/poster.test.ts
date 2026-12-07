import { describe, expect, it } from 'vitest';
import { emptyDay, emptyProgress } from '../../lib/defaults';
import type { CardView } from '../../languages/types';
import type { StoredCard } from '../../lib/types';
import { POSTER_MAX_CHARS, charsFrom, posterData, posterYears } from './poster';

const card = (state: number, last: string): StoredCard => ({ due: last, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 3, lapses: 0, state, last_review: last });
const view = (word: string): CardView => ({ front: word, word, reading: '', meaning: '', speak: word });
const VIEWS: Record<string, CardView> = { 'v:1': view('日本語'), 'v:2': view('水'), 'v:3': view('ありがとう') };
const cardView = (id: string) => VIEWS[id] ?? null;
const NOW = new Date(2026, 5, 15, 12);

describe('charsFrom', () => {
  it('keeps single characters and takes kanji or syllables from words', () => {
    expect(charsFrom('あ', 'ja')).toEqual(['あ']);
    expect(charsFrom('勉強する', 'ja')).toEqual(['勉', '強']);
    expect(charsFrom('ありがとう', 'ja')).toEqual([]);
    expect(charsFrom('ㄱ', 'ko')).toEqual(['ㄱ']);
    expect(charsFrom('학교', 'ko')).toEqual(['학', '교']);
    expect(charsFrom('水', 'ko')).toEqual([]);
    expect(charsFrom('a', 'ja')).toEqual([]);
  });
});

describe('posterYears', () => {
  it('lists studied years and this year, newest first', () => {
    const a = { '2024-03-01': { ...emptyDay(), reviews: 2 }, '2025-01-01': emptyDay() };
    expect(posterYears(a, NOW)).toEqual([2026, 2024]);
  });
});

describe('posterData', () => {
  const p = emptyProgress();
  p.activity = {
    '2026-01-01': { ...emptyDay(), reviews: 10, seconds: 600, learned: ['あ', '学校'] },
    '2026-01-02': { ...emptyDay(), reviews: 4, seconds: 120, learned: ['あ', '水'] },
    '2026-01-03': { ...emptyDay(), reviews: 1 },
    '2026-03-10': { ...emptyDay(), writing: 1 },
    '2025-12-31': { ...emptyDay(), reviews: 99, learned: ['古'] },
  };
  p.journal = { '2026-03-10': { text: '水を飲みます。' }, '2025-12-31': { text: '古い' } };
  p.cards = { 'v:1': card(2, '2026-02-01T00:00:00Z'), 'v:2': card(2, '2026-02-01T00:00:00Z'), 'v:3': card(1, '2026-02-01T00:00:00Z') };

  const d = posterData(2026, p, 'ja', cardView, NOW);

  it('lays out every day of the year in week columns', () => {
    expect(d.days).toHaveLength(365);
    expect(d.days[0]).toMatchObject({ key: '2026-01-01', col: 0, row: 4 }); // a Thursday
    expect(d.days[364].key).toBe('2026-12-31');
    expect(d.weeks).toBe(53);
    expect(d.months.map((m) => m.label)).toEqual(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
  });

  it('marks days after today as future, and only counts this year', () => {
    expect(d.days.find((x) => x.key === '2026-06-15')?.future).toBe(false);
    expect(d.days.find((x) => x.key === '2026-06-16')?.future).toBe(true);
    expect(d.days[0].level).toBe(4);
    expect(d.stats).toEqual({ daysStudied: 4, longestStreak: 3, answers: 15, minutes: 12, sentences: 1 });
  });

  it('collects characters learned in the year, without repeats, then from learned cards', () => {
    expect(d.chars).toEqual(['あ', '学', '校', '水', '日', '本', '語']);
  });

  it('gives an empty, all-zero year when nothing was studied', () => {
    const empty = posterData(2027, emptyProgress(), 'ja', cardView, NOW);
    expect(empty.stats).toEqual({ daysStudied: 0, longestStreak: 0, answers: 0, minutes: 0, sentences: 0 });
    expect(empty.chars).toEqual([]);
    expect(empty.days.every((x) => x.future && x.level === 0)).toBe(true);
  });

  it('has 366 days in a leap year', () => {
    const leap = posterData(2028, emptyProgress(), 'ja', cardView, NOW);
    expect(leap.days).toHaveLength(366);
    expect(leap.days[365].key).toBe('2028-12-31');
  });

  it('caps the character grid', () => {
    const many = emptyProgress();
    for (let k = 1; k < 10; k++) many.activity[`2026-01-0${k}`] = { ...emptyDay(), reviews: 1, learned: Array.from({ length: 40 }, (_, i) => String.fromCodePoint(0x4e00 + k * 40 + i)) };
    expect(posterData(2026, many, 'ja', cardView, NOW).chars).toHaveLength(POSTER_MAX_CHARS);
  });
});
