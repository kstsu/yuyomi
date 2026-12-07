import type { AppState, DayActivity, LangId, LangProgress } from './types';

export const emptyDay = (): DayActivity => ({ reviews: 0, lessons: 0, pron: 0, seconds: 0, newCards: 0 });
export const emptyProgress = (): LangProgress => ({ cards: {}, script: {}, grammar: {}, activity: {} });

export function defaultState(): AppState {
  return {
    version: 2,
    settings: {
      language: 'ja',
      level: 'beginner',
      newPerDay: 10,
      dailyGoalMinutes: 15,
      dailyGoalReviews: 20,
      reminderEnabled: true,
      reminderTime: '19:00',
      showRomaji: true,
      showFurigana: true,
      whisperModel: 'base',
      audioSource: 'auto',
      voices: { ja: 0, ko: 0 },
      onboarded: false,
    },
    progress: { ja: emptyProgress() },
  };
}

export function getProgress(s: AppState, lang: LangId = s.settings.language): LangProgress {
  return s.progress[lang] ?? emptyProgress();
}

/** Merge a possibly old/partial saved state with defaults (also used for import). */
export function normalizeState(raw: unknown): AppState {
  const d = defaultState();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const progress: AppState['progress'] = {};
  if (r.version === 1) {
    // v1 stored Japanese progress at the top level.
    progress.ja = { cards: r.cards ?? {}, script: r.kana ?? {}, grammar: r.grammar ?? {}, activity: r.activity ?? {} };
  } else {
    for (const [lang, p] of Object.entries((r.progress ?? {}) as Record<string, Partial<LangProgress>>)) {
      progress[lang as LangId] = { ...emptyProgress(), ...p };
    }
  }
  if (!progress.ja) progress.ja = emptyProgress();
  return { version: 2, settings: { ...d.settings, ...(r.settings ?? {}) }, progress, notifiedOn: r.notifiedOn };
}
