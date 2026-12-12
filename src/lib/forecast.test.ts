import { describe, expect, it } from 'vitest';
import { dayLabel, forecastLine, reviewForecast, todayLine } from './forecast';
import type { StoredCard } from './types';

const card = (due: Date): StoredCard => ({ due: due.toISOString(), stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 });
// Wednesday 10 June 2026, 15:30 local time.
const NOW = new Date(2026, 5, 10, 15, 30);
const at = (dayOffset: number, h = 12, m = 0) => new Date(2026, 5, 10 + dayOffset, h, m);

describe('reviewForecast', () => {
  it('buckets cards by local day, starting with today', () => {
    const f = reviewForecast({ a: card(at(0, 18)), b: card(at(1)), c: card(at(1, 9)), d: card(at(3)), e: card(at(6, 23, 59)) }, NOW);
    expect(f.days.map((d) => d.count)).toEqual([1, 2, 0, 1, 0, 0, 1]);
    expect(f.tomorrow).toBe(2);
    expect(f.total).toBe(5);
    expect(f.max).toBe(2);
  });

  it('puts overdue cards on today', () => {
    const f = reviewForecast({ a: card(at(-9)), b: card(at(0, 8)), c: card(at(1)) }, NOW);
    expect(f.days[0].count).toBe(2);
    expect(f.tomorrow).toBe(1);
  });

  it('respects local midnight exactly', () => {
    const f = reviewForecast({ late: card(at(0, 23, 59)), midnight: card(at(1, 0, 0)), edge: card(new Date(2026, 5, 17, 0, 0)) }, NOW);
    expect(f.days[0].count).toBe(1);
    expect(f.days[1].count).toBe(1);
    expect(f.total).toBe(2); // 17 June 00:00 is the 8th day: outside the window
  });

  it('keys days like the study record', () => {
    const f = reviewForecast({}, NOW);
    expect(f.days.map((d) => d.key)).toEqual(['2026-06-10', '2026-06-11', '2026-06-12', '2026-06-13', '2026-06-14', '2026-06-15', '2026-06-16']);
  });

  it('is empty and safe with no cards or a bad date', () => {
    const f = reviewForecast({ bad: { ...card(NOW), due: 'nope' } }, NOW);
    expect(f.total).toBe(0);
    expect(f.max).toBe(1);
  });

  it('crosses a month end', () => {
    const f = reviewForecast({ a: card(new Date(2026, 6, 1, 10)) }, new Date(2026, 5, 29, 10));
    expect(f.days.map((d) => d.key).slice(0, 4)).toEqual(['2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02']);
    expect(f.days[2].count).toBe(1);
  });
});

describe('forecast text', () => {
  it('words the headline', () => {
    expect(forecastLine(reviewForecast({}, NOW))).toBe('Nothing is due tomorrow.');
    expect(forecastLine(reviewForecast({ a: card(at(1)) }, NOW))).toBe("You'll have 1 review tomorrow.");
    const many = Object.fromEntries(Array.from({ length: 32 }, (_, i) => [`c${i}`, card(at(1))]));
    expect(forecastLine(reviewForecast(many, NOW))).toBe("You'll have 32 reviews tomorrow.");
  });
  it('words today and labels days', () => {
    const f = reviewForecast({ a: card(at(0, 20)) }, NOW);
    expect(todayLine(f)).toBe('1 review due today.');
    expect(todayLine(reviewForecast({}, NOW))).toBe('Nothing is due today.');
    expect(dayLabel(f.days[0], 0)).toBe('Today');
    expect(dayLabel(f.days[1], 1)).toBe('Thu');
  });
});
