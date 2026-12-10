import type { AppState, LangProgress } from '../../lib/types';
import type { LanguageConfig } from '../../languages/types';
import { exampleSentences } from '../../lib/sentences';
import { buildQueue } from '../flashcards/queue';
import { listeningPool } from '../listening/quiz';
import { createSession, planCards, type SessionState } from './session';

/** A fresh session from today's queue and the language's content. */
export function newSession(lang: LanguageConfig, progress: LangProgress, settings: AppState['settings'], rng: () => number = Math.random): SessionState {
  const q = buildQueue(lang.decks, 'all', progress, settings.level, settings.newPerDay);
  const plan = planCards(q.due, q.newCards);
  const sessionWords = [...plan.due, ...plan.newCards].flatMap((id) => { const v = lang.cardView(id); return v ? [v.word] : []; });
  return createSession({
    due: q.due, newCards: q.newCards, sessionWords, rng,
    listenPool: listeningPool(lang, settings.level, 'meaning'),
    sentences: exampleSentences(lang, lang.vocabFor(settings.level)),
  });
}

