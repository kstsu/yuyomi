import { useMemo } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dueIds } from '../../lib/srs';
import { dayKey } from '../../lib/dates';
import { customTodo } from '../../lib/customDecks';
import type { LangProgress, Level } from '../../lib/types';
import type { Deck } from '../../languages/types';
import { plural } from '../../lib/plural';

/** deckId 'all' = every deck of the language. New cards are interleaved across decks. */
export function buildQueue(decks: Deck[], deckId: string, p: LangProgress, level: Level, newPerDay: number, now = new Date()) {
  const chosen = deckId === 'all' ? decks : decks.filter((d) => d.id === deckId);
  const lists = chosen.map((d) => d.cardIds(level));
  const inDeck = new Set(lists.flat());
  const due = dueIds(p.cards, now).filter((id) => inDeck.has(id));
  const usedToday = p.activity[dayKey(now)]?.newCards ?? 0;
  const remaining = Math.max(0, newPerDay - usedToday);
  const fresh = lists.map((l) => l.filter((id) => !p.cards[id]));
  // Round-robin: two from the first deck (vocabulary), then one from each other deck.
  const out: string[] = [];
  const idx = fresh.map(() => 0);
  while (out.length < remaining && fresh.some((l, i) => idx[i] < l.length)) {
    fresh.forEach((l, i) => {
      const take = i === 0 ? 2 : 1;
      for (let t = 0; t < take && idx[i] < l.length && out.length < remaining; t++) out.push(l[idx[i]++]);
    });
  }
  return { due, newCards: out };
}

/** New cards of one picked deck that were never studied, whatever today's limit is. 0 for 'all'. */
export function unseenInDeck(decks: Deck[], deckId: string, p: LangProgress, level: Level): number {
  if (deckId === 'all') return 0;
  const chosen = decks.find((d) => d.id === deckId);
  return chosen ? chosen.cardIds(level).filter((id) => !p.cards[id]).length : 0;
}

/**
 * How many cards Flashcards has today in deck 'all': the built-in decks' queue plus the learner's own decks that
 * are on. Own decks are counted from their card count and schedules, so Today never loads the deck file.
 */
export function studyCounts(decks: Deck[], p: LangProgress, level: Level, newPerDay: number, now = new Date()): { due: number; fresh: number } {
  const q = buildQueue(decks, 'all', p, level, newPerDay, now);
  const own = customTodo(p.decks, p.cards, now);
  const remaining = Math.max(0, newPerDay - (p.activity[dayKey(now)]?.newCards ?? 0));
  // q.newCards is already capped at `remaining`, so this is min(remaining, built-in new + own new).
  return { due: q.due.length + own.due, fresh: Math.min(remaining, q.newCards.length + own.fresh) };
}

export function useStudyCounts() {
  const { state } = useApp();
  const { lang, progress } = useLang();
  return useMemo(() => studyCounts(lang.decks, progress, state.settings.level, state.settings.newPerDay),
    [lang, progress, state.settings.level, state.settings.newPerDay]);
}

export function cardsWaiting(due: number, fresh: number): string {
  return [due && plural(due, 'review'), fresh && plural(fresh, 'new card')].filter(Boolean).join(' and ');
}
