import type { LangProgress } from './types';
import { newCard, review, Rating, type Grade } from './srs';
import { dayKey } from './dates';
import { emptyDay } from './defaults';
import { addLearned, addMistake } from './notebook';

/** Longest word the study record keeps, and longest text of a mistakes notebook entry (see normalizeState). */
const LEARNED_MAX_LEN = 40;
const MISTAKE_MAX_LEN = 300;
const clip = (s: string): string => (s.length <= MISTAKE_MAX_LEN ? s : `${s.slice(0, MISTAKE_MAX_LEN - 1).replace(/[\ud800-\udbff]$/, '')}…`);

/** What the study record and the mistakes notebook need to know about the rated card. */
export interface RatedCard { word: string; reading: string; meaning: string }

/**
 * One flashcard rating, everywhere it happens (Flashcards page and quick review): the card is rescheduled, today's
 * review count goes up, a new card answered from memory counts as learned today, and "Again" goes to the mistakes
 * notebook. `now` is passed in so a caller can compute the same next card (FSRS fuzz is seeded from the card and time).
 */
export function applyRating(p: LangProgress, id: string, grade: Grade, card: RatedCard | null, now: Date = new Date()): LangProgress {
  const stored = p.cards[id];
  const isNew = !stored;
  const next = review(stored ?? newCard(now), grade, now);
  const k = dayKey(now);
  const cur = p.activity[k] ?? emptyDay();
  let day = { ...cur, reviews: cur.reviews + 1, newCards: cur.newCards + (isNew ? 1 : 0) };
  // The study record lists short words only (own cards can have long fronts; see normalizeDay).
  if (isNew && grade !== Rating.Again && card && card.word.length <= LEARNED_MAX_LEN) day = addLearned(day, [card.word]);
  const out: LangProgress = { ...p, cards: { ...p.cards, [id]: next }, activity: { ...p.activity, [k]: day } };
  if (grade === Rating.Again && card) {
    // Cut to what the notebook keeps when it is loaded again (own cards can have long backs).
    const m = { source: 'flashcards' as const, item: clip(card.word), reading: clip(card.reading), answer: clip(card.meaning), note: 'Rated Again' };
    out.mistakes = addMistake(p.mistakes, m, k);
  }
  return out;
}
