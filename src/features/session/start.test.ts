import { describe, expect, it } from 'vitest';
import { loadLanguage } from '../../languages';
import { defaultState, getProgress } from '../../lib/defaults';
import { studySource } from '../../lib/customDecks';
import { newCard } from '../../lib/srs';
import { newSession } from './start';

describe('newSession with own decks', () => {
  it('studies own decks that are on, like Flashcards "All decks", and leaves out the rest', async () => {
    const ja = await loadLanguage('ja');
    const settings = { ...defaultState().settings, newPerDay: 0 };
    const p = getProgress(defaultState(), 'ja');
    const decks = [{ id: 'deckaaaa', name: 'Work', enabled: true, size: 1 }, { id: 'deckbbbb', name: 'Off', enabled: false, size: 1 }];
    const progress = { ...p, decks, cards: { 'c:deckaaaa:card0001': newCard(new Date('2026-01-01')), 'c:deckbbbb:card0001': newCard(new Date('2026-01-01')) } };
    const content = { decks: { deckaaaa: [{ id: 'card0001', front: 'お疲れ様', back: 'good work' }], deckbbbb: [{ id: 'card0001', front: '猫', back: 'cat' }] } };
    const rng = () => 0.5;

    const withOwn = newSession(ja, progress, settings, { rng, study: studySource(ja.decks, ja.cardView, decks, content) });
    expect(withOwn.run.queue).toEqual(['c:deckaaaa:card0001']);

    // Before the deck file is loaded (or without own decks), only built-in cards are planned.
    expect(newSession(ja, progress, settings, { rng }).run.queue).toEqual([]);
  });
});
