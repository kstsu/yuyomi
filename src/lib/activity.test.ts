import { describe, it, expect } from 'vitest';
import { activityCount, buildHeatmap, computeStreak, levelFor, mergeActivity, monthGrid } from './activity';
import type { DayActivity } from './types';

const day = (p: Partial<DayActivity>): DayActivity => ({ reviews: 0, lessons: 0, pron: 0, seconds: 0, newCards: 0, writing: 0, ...p });

describe('activity count', () => {
  it('sums reviews, lessons, pronunciation and whole minutes', () => {
    expect(activityCount(day({ reviews: 10, lessons: 1, pron: 2, seconds: 330 }))).toBe(18);
    expect(activityCount(undefined)).toBe(0);
  });
  it('counts a journal sentence as activity', () => {
    expect(activityCount(day({ writing: 1 }))).toBe(1);
  });
  it('counts a finished reading story as activity', () => {
    expect(activityCount(day({ reading: 2, reviews: 1 }))).toBe(3);
  });
});

describe('heatmap', () => {
  const end = new Date(2026, 11, 7); // Mon Dec 7 2026
  const act = { '2026-12-07': day({ reviews: 40 }), '2026-12-01': day({ reviews: 10 }), '2025-12-01': day({ reviews: 99 }) };
  const hm = buildHeatmap(act, end, 365);

  it('uses full weeks starting Sunday and covers the range', () => {
    expect(hm.weeks.every((w) => w.length === 7)).toBe(true);
    expect(hm.weeks[0][0].date.getDay()).toBe(0);
    expect(hm.weeks.length).toBeGreaterThanOrEqual(53);
  });
  it('ignores days outside the range and computes totals', () => {
    expect(hm.total).toBe(50);
    expect(hm.max).toBe(40);
  });
  it('assigns intensity levels relative to max', () => {
    const cells = hm.weeks.flat();
    expect(cells.find((c) => c.key === '2026-12-07')?.level).toBe(4);
    expect(cells.find((c) => c.key === '2026-12-01')?.level).toBe(1);
    expect(levelFor(0, 10)).toBe(0);
    expect(levelFor(6, 10)).toBe(3);
  });
  it('has month labels in order', () => {
    expect(hm.months.length).toBeGreaterThanOrEqual(12);
    expect(hm.months[hm.months.length - 1].label).toBe('Dec');
  });
});

describe('streaks', () => {
  const today = new Date(2026, 11, 7);
  it('counts consecutive days including today', () => {
    const a = { '2026-12-05': day({ reviews: 1 }), '2026-12-06': day({ reviews: 1 }), '2026-12-07': day({ lessons: 1 }) };
    expect(computeStreak(a, today)).toEqual({ current: 3, longest: 3 });
  });
  it('keeps the streak alive if today is not done yet', () => {
    const a = { '2026-12-05': day({ reviews: 1 }), '2026-12-06': day({ reviews: 1 }) };
    expect(computeStreak(a, today).current).toBe(2);
  });
  it('breaks after a missed day and tracks longest', () => {
    const a = {
      '2026-11-01': day({ reviews: 1 }), '2026-11-02': day({ reviews: 1 }), '2026-11-03': day({ reviews: 1 }),
      '2026-12-04': day({ reviews: 1 }), '2026-12-05': day({ reviews: 0 }),
    };
    expect(computeStreak(a, today)).toEqual({ current: 0, longest: 3 });
  });
  it('handles month boundaries', () => {
    const a = { '2026-11-30': day({ reviews: 1 }), '2026-12-01': day({ reviews: 1 }) };
    expect(computeStreak(a, new Date(2026, 11, 1)).current).toBe(2);
  });
});

describe('month grid', () => {
  it('pads to full weeks', () => {
    const g = monthGrid(2026, 11); // Dec 2026 starts Tuesday
    expect(g[0][0]).toBeNull();
    expect(g[0][2]?.getDate()).toBe(1);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
  });
});

describe('mergeActivity', () => {
  it('sums per-language activity by day', () => {
    const m = mergeActivity([{ '2026-12-01': day({ reviews: 2 }) }, { '2026-12-01': day({ reviews: 3, pron: 1 }), '2026-12-02': day({ lessons: 1 }) }]);
    expect(m['2026-12-01'].reviews).toBe(5);
    expect(m['2026-12-01'].pron).toBe(1);
    expect(m['2026-12-02'].lessons).toBe(1);
  });
  it('sums writing and joins learned items', () => {
    const m = mergeActivity([{ '2026-12-01': day({ writing: 1, learned: ['日'] }) }, { '2026-12-01': day({ learned: ['가'] }) }]);
    expect(m['2026-12-01'].writing).toBe(1);
    expect(m['2026-12-01'].learned).toEqual(['日', '가']);
  });
  it('sums stories read, and leaves the count out of days without one', () => {
    const m = mergeActivity([{ '2026-12-01': day({ reading: 1 }), '2026-12-02': day({ reviews: 1 }) }, { '2026-12-01': day({ reading: 2 }) }]);
    expect(m['2026-12-01'].reading).toBe(3);
    expect(m['2026-12-02']).not.toHaveProperty('reading');
  });
});
