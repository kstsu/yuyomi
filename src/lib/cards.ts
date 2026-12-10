/**
 * Adding a word to the learner's flashcards. One path for every place that offers "Add to my cards" (the look up
 * window through the main window's handler, and the graded reader), so a card is created the same way everywhere.
 */
import type { LangProgress, Level } from './types';
import type { Deck } from '../languages/types';
import { newCard } from './srs';

/** The progress with a new card for `cardId`; unchanged (same object) when the card already exists. */
export function withNewCard(p: LangProgress, cardId: string, now: Date = new Date()): LangProgress {
  return Object.hasOwn(p.cards, cardId) ? p : { ...p, cards: { ...p.cards, [cardId]: newCard(now) } };
}

/** True when the Flashcards page would show this card at the learner's level (otherwise it waits for a level change). */
export function isInStudy(decks: readonly Deck[], level: Level, cardId: string): boolean {
  return decks.some((d) => d.cardIds(level).includes(cardId));
}
