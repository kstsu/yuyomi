import { describe, it, expect } from 'vitest';
import { buildQueue } from './queue';
import { emptyProgress } from '../../lib/defaults';
import { newCard } from '../../lib/srs';

const decks = [
  { id: 'vocab', label: 'V', cardIds: () => ['v1', 'v2', 'v3', 'v4', 'v5'] },
  { id: 'kanji', label: 'K', cardIds: () => ['k1', 'k2'] },
];
const now = new Date('2026-12-07T12:00:00');

describe('study queue', () => {
  it('limits new cards and interleaves decks', () => {
    const q = buildQueue(decks, 'all', emptyProgress(), 'beginner', 5, now);
    expect(q.newCards).toEqual(['v1', 'v2', 'k1', 'v3', 'v4']);
  });
  it('subtracts new cards already studied today', () => {
    const p = emptyProgress();
    p.activity['2026-12-07'] = { reviews: 3, lessons: 0, pron: 0, seconds: 0, newCards: 3, writing: 0 };
    expect(buildQueue(decks, 'all', p, 'beginner', 5, now).newCards).toHaveLength(2);
  });
  it('includes due cards of the chosen deck only', () => {
    const p = emptyProgress();
    p.cards.v1 = newCard(new Date('2026-12-01'));
    p.cards.k1 = newCard(new Date('2026-12-01'));
    const q = buildQueue(decks, 'kanji', p, 'beginner', 5, now);
    expect(q.due).toEqual(['k1']);
    expect(q.newCards).toEqual(['k2']);
  });
});
