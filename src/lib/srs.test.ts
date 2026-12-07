import { describe, it, expect } from 'vitest';
import { newCard, review, Rating, dueIds, isDue, formatInterval, isLearned } from './srs';

const t0 = new Date('2026-01-01T10:00:00Z');

describe('SRS (FSRS)', () => {
  it('new card is due immediately', () => {
    expect(isDue(newCard(t0), t0)).toBe(true);
  });

  it('Again schedules sooner than Good, Good sooner than Easy', () => {
    const c = newCard(t0);
    const again = new Date(review(c, Rating.Again, t0).due).getTime();
    const good = new Date(review(c, Rating.Good, t0).due).getTime();
    const easy = new Date(review(c, Rating.Easy, t0).due).getTime();
    expect(again).toBeLessThanOrEqual(good);
    expect(good).toBeLessThan(easy);
  });

  it('repeated Good reviews grow the interval and graduate the card', () => {
    let c = newCard(t0);
    let now = t0;
    let lastGap = 0;
    for (let i = 0; i < 5; i++) {
      c = review(c, Rating.Good, now);
      const gap = new Date(c.due).getTime() - now.getTime();
      expect(gap).toBeGreaterThanOrEqual(lastGap);
      lastGap = gap;
      now = new Date(c.due);
    }
    expect(isLearned(c)).toBe(true);
    expect(lastGap).toBeGreaterThan(24 * 3600 * 1000);
  });

  it('Again on a review card counts a lapse', () => {
    let c = newCard(t0);
    c = review(c, Rating.Easy, t0);
    c = review(c, Rating.Again, new Date(c.due));
    expect(c.lapses).toBe(1);
  });

  it('dueIds returns only due cards, oldest first', () => {
    const a = { ...newCard(t0), due: '2026-01-01T09:00:00.000Z' };
    const b = { ...newCard(t0), due: '2026-01-01T08:00:00.000Z' };
    const c = { ...newCard(t0), due: '2026-01-05T08:00:00.000Z' };
    expect(dueIds({ a, b, c }, t0)).toEqual(['b', 'a']);
  });

  it('formats intervals', () => {
    expect(formatInterval(5 * 60000)).toBe('5m');
    expect(formatInterval(3 * 3600000)).toBe('3h');
    expect(formatInterval(4 * 86400000)).toBe('4d');
  });
});

describe('SRS details', () => {
  it('fromStored/toStored round-trips every field', async () => {
    const { fromStored, toStored } = await import('./srs');
    let c = newCard(t0);
    c = review(c, Rating.Good, t0);
    c = review(c, Rating.Good, new Date(c.due));
    const withReview = { ...c };
    expect(withReview.last_review).toBeDefined();
    expect(toStored(fromStored(withReview))).toEqual(withReview);
    const fresh = newCard(t0);
    expect(toStored(fromStored(fresh))).toEqual(fresh);
    expect('last_review' in fromStored(fresh) ? fromStored(fresh).last_review : undefined).toBeUndefined();
  });

  it('counts lapsed (relearning) cards as learned, but not new/learning ones', () => {
    const base = newCard(t0);
    expect(isLearned({ ...base, state: 0 })).toBe(false);
    expect(isLearned({ ...base, state: 1 })).toBe(false);
    expect(isLearned({ ...base, state: 2 })).toBe(true);
    expect(isLearned({ ...base, state: 3 })).toBe(true);
    expect(isLearned(undefined)).toBe(false);
  });

  it('formats long intervals without "12mo" or "0.9y"', () => {
    const day = 86400000;
    expect(formatInterval(45 * day)).toBe('1mo');
    expect(formatInterval(300 * day)).toBe('10mo');
    expect(formatInterval(340 * day)).toBe('11mo');
    expect(formatInterval(351 * day)).toBe('1y');
    expect(formatInterval(400 * day)).toBe('1.1y');
    expect(formatInterval(365 * day)).toBe('1y');
    expect(formatInterval(730 * day)).toBe('2y');
    for (let d = 28; d < 800; d++) expect(formatInterval(d * day)).not.toMatch(/^(12mo|0\.\d+y)$/);
  });
});
