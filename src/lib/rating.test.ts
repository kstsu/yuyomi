import { describe, expect, it } from 'vitest';
import { applyRating } from './rating';
import { emptyProgress } from './defaults';
import { newCard, Rating, review } from './srs';

const now = new Date('2026-12-08T10:00:00');
const card = { word: '水', reading: 'みず', meaning: 'water' };

describe('applyRating', () => {
  it('reschedules a known card and counts one review', () => {
    const p = emptyProgress();
    p.cards['v:v5-1'] = newCard(new Date('2026-12-01T10:00:00'));
    const out = applyRating(p, 'v:v5-1', Rating.Good, card, now);
    expect(out.cards['v:v5-1']).toEqual(review(p.cards['v:v5-1'], Rating.Good, now));
    expect(out.activity['2026-12-08']).toMatchObject({ reviews: 1, newCards: 0 });
    expect(out.activity['2026-12-08'].learned).toBeUndefined();
    expect(out.mistakes).toEqual([]);
  });

  it('counts a new card answered from memory as learned today', () => {
    const out = applyRating(emptyProgress(), 'v:v5-1', Rating.Good, card, now);
    expect(out.activity['2026-12-08']).toMatchObject({ reviews: 1, newCards: 1, learned: ['水'] });
  });

  it('sends Again to the mistakes notebook and does not count it as learned', () => {
    const out = applyRating(emptyProgress(), 'v:v5-1', Rating.Again, card, now);
    expect(out.activity['2026-12-08'].learned).toBeUndefined();
    expect(out.mistakes[0]).toMatchObject({ source: 'flashcards', item: '水', reading: 'みず', answer: 'water', note: 'Rated Again', date: '2026-12-08' });
  });

  it('adds to the counters already there and leaves the input untouched', () => {
    const p = emptyProgress();
    p.activity['2026-12-08'] = { reviews: 4, lessons: 1, pron: 0, seconds: 30, newCards: 2, writing: 0 };
    const before = JSON.stringify(p);
    const out = applyRating(p, 'x', Rating.Hard, null, now);
    expect(out.activity['2026-12-08']).toMatchObject({ reviews: 5, newCards: 3, lessons: 1, seconds: 30 });
    expect(JSON.stringify(p)).toBe(before);
  });

  it('gives the same next card for the same time (callers can preview it)', () => {
    const a = applyRating(emptyProgress(), 'k', Rating.Easy, card, now).cards.k;
    const b = applyRating(emptyProgress(), 'k', Rating.Easy, card, now).cards.k;
    expect(a).toEqual(b);
  });
});

describe('applyRating with long own cards', () => {
  it('keeps notebook entries and learned words within what a reload keeps', () => {
    const long = { word: 'w'.repeat(200), reading: '', meaning: 'm'.repeat(500) };
    const missed = applyRating(emptyProgress(), 'c:deckaaaa:card0001', Rating.Again, long, now);
    expect(missed.mistakes[0].answer.length).toBeLessThanOrEqual(300);
    expect(missed.mistakes[0].item.length).toBeLessThanOrEqual(300);
    const known = applyRating(emptyProgress(), 'c:deckaaaa:card0001', Rating.Good, long, now);
    expect(known.activity['2026-12-08'].learned).toBeUndefined();
  });
});
