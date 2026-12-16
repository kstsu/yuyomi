import type { AppState, LangProgress } from '../../lib/types';
import type { LanguageConfig } from '../../languages/types';
import { exampleSentences } from '../../lib/sentences';
import { buildQueue } from '../flashcards/queue';
import type { StudySource } from '../../lib/customDecks';
import { listeningPool } from '../listening/quiz';
import { createSession, planCards, type SessionState } from './session';

/**
 * A fresh session from today's queue and the language's content. `study` is what Flashcards' "All decks" studies:
 * the built-in decks plus the learner's own decks that are on (useStudySource); without it, built-in decks only.
 */
export function newSession(lang: LanguageConfig, progress: LangProgress, settings: AppState['settings'], rng: () => number = Math.random, study: StudySource = lang, cardsOnly = false): SessionState {
  const q = buildQueue(study.decks, 'all', progress, settings.level, settings.newPerDay);
  const plan = planCards(q.due, q.newCards);
  const sessionWords = [...plan.due, ...plan.newCards].flatMap((id) => { const v = study.cardView(id); return v ? [v.word] : []; });
  return createSession({
    due: q.due, newCards: q.newCards, sessionWords, rng, cardsOnly,
    listenPool: listeningPool(lang, settings.level, 'meaning'),
    sentences: exampleSentences(lang, lang.vocabFor(settings.level)),
  });
}

