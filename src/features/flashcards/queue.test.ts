import { describe, it, expect } from 'vitest';
import { buildQueue, studyCounts, unseenInDeck } from './queue';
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

describe('new cards the daily limit holds back', () => {
  it('counts the unseen cards of the picked deck only', () => {
    const p = emptyProgress();
    p.cards.v1 = newCard(new Date('2026-12-01'));
    expect(unseenInDeck(decks, 'vocab', p, 'beginner')).toBe(4);
    expect(unseenInDeck(decks, 'kanji', p, 'beginner')).toBe(2);
    expect(unseenInDeck(decks, 'all', p, 'beginner')).toBe(0);
    expect(unseenInDeck(decks, 'gone', p, 'beginner')).toBe(0);
  });
});

describe('own decks in the queue', () => {
  const own = { id: 'custom:deckaaaa', label: 'Mine', cardIds: () => ['c:deckaaaa:card0001', 'c:deckaaaa:card0002'] };

  it('interleaves new own cards after the built-in decks and includes their due cards', () => {
    const p = emptyProgress();
    p.cards['c:deckaaaa:card0001'] = newCard(new Date('2026-12-01'));
    const q = buildQueue([...decks, own], 'all', p, 'beginner', 5, now);
    expect(q.due).toEqual(['c:deckaaaa:card0001']);
    expect(q.newCards).toEqual(['v1', 'v2', 'k1', 'c:deckaaaa:card0002', 'v3']);
  });

  it('studies one own deck on its own', () => {
    expect(buildQueue([...decks, own], 'custom:deckaaaa', emptyProgress(), 'beginner', 5, now).newCards).toEqual(['c:deckaaaa:card0001', 'c:deckaaaa:card0002']);
  });
});

describe('studyCounts (Today)', () => {
  it('adds own decks that are on, counted from the deck list without the deck file', () => {
    const p = emptyProgress();
    p.decks = [{ id: 'deckaaaa', name: 'Mine', enabled: true, size: 3 }, { id: 'deckbbbb', name: 'Off', enabled: false, size: 9 }];
    p.cards['c:deckaaaa:card0001'] = newCard(new Date('2026-12-01'));
    p.cards['c:deckbbbb:card0001'] = newCard(new Date('2026-12-01'));
    p.cards.v1 = newCard(new Date('2026-12-01'));
    // Built in: 1 due, 6 new (v2-v5, k1, k2). Own: 1 due, 2 new. New cards are capped at 20 a day.
    expect(studyCounts(decks, p, 'beginner', 20, now)).toEqual({ due: 2, fresh: 8 });
    expect(studyCounts(decks, p, 'beginner', 7, now)).toEqual({ due: 2, fresh: 7 });
  });

  it('matches the built-in queue when there are no own decks', () => {
    const q = buildQueue(decks, 'all', emptyProgress(), 'beginner', 5, now);
    expect(studyCounts(decks, emptyProgress(), 'beginner', 5, now)).toEqual({ due: q.due.length, fresh: q.newCards.length });
  });
});
