import { describe, expect, it } from 'vitest';
import { isInStudy, withNewCard } from './cards';
import { emptyProgress } from './defaults';
import type { Deck } from '../languages/types';

const NOW = new Date('2026-12-11T09:00:00Z');

describe('withNewCard', () => {
  it('adds a new, unreviewed card due now', () => {
    const p = withNewCard(emptyProgress(), 'v:v5-11', NOW);
    expect(p.cards['v:v5-11']).toMatchObject({ reps: 0, state: 0, due: NOW.toISOString() });
  });

  it('leaves an existing card (and its history) untouched', () => {
    const once = withNewCard(emptyProgress(), 'v:v5-11', NOW);
    const reviewed = { ...once, cards: { 'v:v5-11': { ...once.cards['v:v5-11']!, reps: 4 } } };
    expect(withNewCard(reviewed, 'v:v5-11', NOW)).toBe(reviewed);
  });
});

describe('isInStudy', () => {
  const decks: Deck[] = [{ id: 'vocab', label: 'Vocabulary', cardIds: (l) => (l === 'beginner' ? ['v:v5-1'] : ['v:v5-1', 'v:v4-1']) }];
  it('is true only when a deck at the level holds the card', () => {
    expect(isInStudy(decks, 'beginner', 'v:v5-1')).toBe(true);
    expect(isInStudy(decks, 'beginner', 'v:v4-1')).toBe(false);
    expect(isInStudy(decks, 'intermediate', 'v:v4-1')).toBe(true);
  });
});
