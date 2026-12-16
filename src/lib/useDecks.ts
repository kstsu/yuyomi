/**
 * React side of the learner's own decks: loading the deck file when a page needs it, keeping the deck list in
 * progress in step with it, and the combined (built-in + own) decks and card views that studying uses.
 */
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { AppState, LangId } from './types';
import { useApp, useLang, updateLangProgress } from './store';
import { decksSnapshot, ensureDecks, retryDecks, subscribeDecks, type DecksSnapshot } from './deckStore';
import { DECK_FILE_MISSING_MESSAGE, deckFileMissing, reconcile, studySource, type DeckContent, type StudySource } from './customDecks';
import { getProgress } from './defaults';

/** The deck file of the active language; loaded when `needed` (nothing is read otherwise). */
export function useDeckFile(needed: boolean): DecksSnapshot & { retry: () => void; missing: boolean } {
  const { update } = useApp();
  const { lang, progress } = useLang();
  const snap = useSyncExternalStore(subscribeDecks, decksSnapshot);
  useEffect(() => { if (needed) void ensureDecks(lang.id); }, [needed, lang.id]);
  const loaded: DecksSnapshot = snap.lang === lang.id ? snap : { lang: lang.id, status: needed ? 'loading' : 'idle', content: null, error: null };

  // A missing or empty file next to a deck list with cards is an error state: nothing is pruned or changed.
  const missing = loaded.status === 'ready' && !!loaded.content && deckFileMissing(progress.decks, loaded.content);
  const mine: DecksSnapshot = missing ? { ...loaded, status: 'error', content: null, error: DECK_FILE_MISSING_MESSAGE } : loaded;

  // Once a non-empty file is loaded, fix card counts in the deck list and drop schedules of cards that are gone.
  const content = mine.status === 'ready' ? mine.content : null;
  useEffect(() => {
    if (content) update((s) => reconcileState(s, lang.id, content));
  }, [content, lang.id, update]);

  const retry = useCallback(() => { void retryDecks(lang.id); }, [lang.id]);
  return { ...mine, retry, missing };
}

function reconcileState(s: AppState, lang: LangId, content: DeckContent): AppState {
  const p = getProgress(s, lang);
  const fix = reconcile(p.decks, content, p.cards);
  return fix ? updateLangProgress(s, lang, (q) => ({ ...q, decks: fix.decks, cards: fix.cards })) : s;
}

/** What Flashcards studies. Own decks that are on are loaded first; until then `loading` is true. */
export function useStudySource(): StudySource & { loading: boolean; error: string | null; retry: () => void } {
  const { lang, progress } = useLang();
  const needed = !!progress.decks?.some((d) => d.enabled);
  const file = useDeckFile(needed);
  const content = needed && file.status === 'ready' ? file.content : null;
  const source = useMemo(() => studySource(lang.decks, lang.cardView, progress.decks, content), [lang, progress.decks, content]);
  return { ...source, loading: needed && file.status === 'loading', error: needed && file.status === 'error' ? file.error : null, retry: file.retry };
}
