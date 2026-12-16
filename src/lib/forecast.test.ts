import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { dayLabel, forecastLine, reviewForecast, todayLine } from './forecast';
import { studiedCards } from './customDecks';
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

describe('reviewForecast filter', () => {
  it('counts only the cards the review queue would show', () => {
    const decks = [{ id: 'vocab', label: 'V', cardIds: () => ['v1', 'v2'] }];
    const cards = { v1: card(at(0)), v3: card(at(0)), 'c:deckon01:aaaa0001': card(at(1)), 'c:deckoff2:aaaa0002': card(at(1)) };
    const include = studiedCards(decks, 'beginner', new Set(['deckon01']));
    const f = reviewForecast(cards, NOW, 7, include);
    expect(f.days.map((d) => d.count)).toEqual([1, 1, 0, 0, 0, 0, 0]);
    expect(f.total).toBe(2);
  });
});

describe('reviewForecast across a daylight saving change', () => {
  beforeAll(() => { vi.stubEnv('TZ', 'America/New_York'); });
  afterAll(() => { vi.unstubAllEnvs(); });

  it('runs in a zone that has daylight saving', () => {
    expect(new Date(2026, 0, 1).getTimezoneOffset()).not.toBe(new Date(2026, 6, 1).getTimezoneOffset());
  });

  it('keeps one bucket per local day over the 23-hour spring day', () => {
    // 8 March 2026: clocks jump from 02:00 to 03:00.
    const f = reviewForecast({ a: card(new Date(2026, 2, 8, 23, 30)), b: card(new Date(2026, 2, 9, 0, 30)), c: card(new Date(2026, 2, 13, 12)) }, new Date(2026, 2, 7, 10));
    expect(f.days.map((d) => d.key)).toEqual(['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13']);
    expect(f.days.map((d) => d.count)).toEqual([0, 1, 1, 0, 0, 0, 1]);
  });

  it('keeps one bucket per local day over the 25-hour autumn day', () => {
    // 1 November 2026: clocks go back from 02:00 to 01:00.
    const f = reviewForecast({ a: card(new Date(2026, 10, 1, 23, 30)), b: card(new Date(2026, 10, 2, 0, 30)) }, new Date(2026, 9, 31, 10));
    expect(f.days.map((d) => d.key).slice(0, 4)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03']);
    expect(f.days.map((d) => d.count)).toEqual([0, 1, 1, 0, 0, 0, 0]);
  });

  it('counts a card overdue from before the change on today', () => {
    const f = reviewForecast({ a: card(new Date(2026, 2, 7, 1)) }, new Date(2026, 2, 8, 12));
    expect(f.days[0].count).toBe(1);
  });
});
