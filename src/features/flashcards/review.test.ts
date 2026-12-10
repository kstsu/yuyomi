import { describe, expect, it } from 'vitest';
import { Rating, type Grade } from '../../lib/srs';
import { cardsLeft, currentCard, newCardsSeen, reviewReducer, startRun, type ReviewRun } from './review';

/** Rates whatever card is showing. */
const rate = (run: ReviewRun, grade: Grade) => reviewReducer(run, { type: 'rated', id: currentCard(run) ?? '', grade });

describe('a review run', () => {
  it('goes through due cards, then new cards', () => {
    const run = startRun(['d1', 'd2'], ['n1']);
    expect(run.queue).toEqual(['d1', 'd2', 'n1']);
    expect(currentCard(run)).toBe('d1');
    expect(cardsLeft(run)).toBe(3);
  });

  it('shows the answer once and hides it for the next card', () => {
    let run = reviewReducer(startRun(['a', 'b'], []), { type: 'reveal' });
    expect(run.shown).toBe(true);
    expect(reviewReducer(run, { type: 'reveal' })).toBe(run);
    run = rate(run, Rating.Good);
    expect(run.shown).toBe(false);
    expect(currentCard(run)).toBe('b');
  });

  it('brings a card rated Again back at the end and counts it as not remembered', () => {
    let run = startRun(['a', 'b'], []);
    run = rate(run, Rating.Again);
    expect(run.queue).toEqual(['a', 'b', 'a']);
    run = rate(run, Rating.Good); // b
    run = rate(run, Rating.Hard); // a again
    expect(cardsLeft(run)).toBe(0);
    expect(currentCard(run)).toBeUndefined();
    expect({ rated: run.rated, remembered: run.remembered, seen: run.seen }).toEqual({ rated: 3, remembered: 2, seen: ['a', 'b'] });
  });

  it('ignores a rating for a card that is no longer current', () => {
    const run = startRun(['a', 'b'], []);
    expect(reviewReducer(run, { type: 'rated', id: 'b', grade: Rating.Good })).toBe(run);
  });

  it('counts the new cards that were studied', () => {
    let run = startRun(['d'], ['n1', 'n2']);
    run = rate(run, Rating.Good);
    run = rate(run, Rating.Again);
    expect(newCardsSeen(run)).toBe(1);
  });
});
