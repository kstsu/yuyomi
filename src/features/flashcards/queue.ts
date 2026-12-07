import { useMemo } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dueIds } from '../../lib/srs';
import { dayKey } from '../../lib/dates';
import type { LangProgress, Level } from '../../lib/types';
import type { Deck } from '../../languages/types';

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

export function useStudyQueue(deckId: string) {
  const { state } = useApp();
  const { lang, progress } = useLang();
  return useMemo(() => buildQueue(lang.decks, deckId, progress, state.settings.level, state.settings.newPerDay),
    [lang, deckId, progress, state.settings.level, state.settings.newPerDay]);
}
