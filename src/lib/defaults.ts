import type { AppState, DayActivity, LangId, LangProgress, Level, ScriptStat, Settings, StoredCard, Theme } from './types';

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
      theme: 'system',
    },
    progress: { ja: emptyProgress() },
  };
}

export function getProgress(s: AppState, lang: LangId = s.settings.language): LangProgress {
  return s.progress[lang] ?? emptyProgress();
}

export const LANG_IDS: readonly LangId[] = ['ja', 'ko'];
const LEVELS: readonly Level[] = ['beginner', 'intermediate', 'advanced'];
const AUDIO_SOURCES: readonly Settings['audioSource'][] = ['auto', 'engine', 'system'];
const WHISPER_MODELS: readonly Settings['whisperModel'][] = ['base', 'small'];
export const THEMES: readonly Theme[] = ['system', 'dark', 'light'];
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Highest save-file version this build understands. */
export const STATE_VERSION = 2;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const nonNeg = (v: unknown): number => (isNum(v) && v >= 0 ? v : 0);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
const validIso = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));

/** Coerce to a finite number clamped to [min, max]; NaN, Infinity and non-numbers fall back. */
export function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (!isNum(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Entries of a record, skipping prototype-polluting keys. */
function safeEntries(v: unknown): [string, unknown][] {
  return isRecord(v) ? Object.entries(v).filter(([k]) => !FORBIDDEN_KEYS.has(k)) : [];
}

function normalizeCard(v: unknown): StoredCard | null {
  if (!isRecord(v) || !validIso(v.due)) return null;
  const state = v.state;
  if (!isNum(state) || !Number.isInteger(state) || state < 0 || state > 3) return null;
  if (![v.stability, v.difficulty, v.scheduled_days, v.reps, v.lapses].every(isNum)) return null;
  return {
    due: v.due,
    stability: Math.max(0, v.stability as number),
    difficulty: Math.max(0, v.difficulty as number),
    scheduled_days: Math.max(0, v.scheduled_days as number),
    learning_steps: nonNeg(v.learning_steps),
    reps: Math.max(0, v.reps as number),
    lapses: Math.max(0, v.lapses as number),
    state,
    ...(validIso(v.last_review) ? { last_review: v.last_review } : {}),
  };
}

function normalizeDay(v: unknown): DayActivity | null {
  if (!isRecord(v)) return null;
  return { reviews: nonNeg(v.reviews), lessons: nonNeg(v.lessons), pron: nonNeg(v.pron), seconds: nonNeg(v.seconds), newCards: nonNeg(v.newCards) };
}

function normalizeProgress(v: unknown): LangProgress {
  const p = emptyProgress();
  if (!isRecord(v)) return p;
  for (const [id, c] of safeEntries(v.cards)) { const card = normalizeCard(c); if (card) p.cards[id] = card; }
  for (const [ch, st] of safeEntries(v.script)) {
    if (!isRecord(st)) continue;
    const stat: ScriptStat = { seen: nonNeg(st.seen), correct: nonNeg(st.correct) };
    p.script[ch] = stat;
  }
  for (const [id, g] of safeEntries(v.grammar)) {
    if (isRecord(g) && isNum(g.best) && typeof g.date === 'string') p.grammar[id] = { best: Math.max(0, g.best), date: g.date };
  }
  for (const [day, a] of safeEntries(v.activity)) {
    const d = normalizeDay(a);
    if (d && DAY_RE.test(day)) p.activity[day] = d;
  }
  return p;
}

function normalizeSettings(v: unknown): Settings {
  const d = defaultState().settings;
  if (!isRecord(v)) return d;
  const voices: Settings['voices'] = {};
  if (isRecord(v.voices)) {
    for (const id of LANG_IDS) if (isNum(v.voices[id])) voices[id] = clampNum(Math.round(v.voices[id]), 0, 9, 0);
  }
  return {
    language: oneOf(v.language, LANG_IDS, d.language),
    level: oneOf(v.level, LEVELS, d.level),
    newPerDay: Math.round(clampNum(v.newPerDay, 0, 100, d.newPerDay)),
    dailyGoalMinutes: Math.round(clampNum(v.dailyGoalMinutes, 1, 240, d.dailyGoalMinutes)),
    dailyGoalReviews: Math.round(clampNum(v.dailyGoalReviews, 1, 1000, d.dailyGoalReviews)),
    reminderEnabled: typeof v.reminderEnabled === 'boolean' ? v.reminderEnabled : d.reminderEnabled,
    reminderTime: typeof v.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.reminderTime) ? v.reminderTime : d.reminderTime,
    showRomaji: typeof v.showRomaji === 'boolean' ? v.showRomaji : d.showRomaji,
    showFurigana: typeof v.showFurigana === 'boolean' ? v.showFurigana : d.showFurigana,
    whisperModel: oneOf(v.whisperModel, WHISPER_MODELS, d.whisperModel),
    audioSource: oneOf(v.audioSource, AUDIO_SOURCES, d.audioSource),
    voices: { ...d.voices, ...voices },
    onboarded: typeof v.onboarded === 'boolean' ? v.onboarded : d.onboarded,
    theme: oneOf(v.theme, THEMES, d.theme),
  };
}

/**
 * Validate and merge a possibly old, partial or corrupt saved state with defaults (also used for import).
 * Bad fields are dropped or reset to defaults; input that is not a save file at all, or that comes from a
 * newer version of the app, throws an Error with a user-readable message. null/undefined means "no save yet".
 */
export function normalizeState(raw: unknown): AppState {
  if (raw === null || raw === undefined) return defaultState();
  if (!isRecord(raw)) throw new Error('This is not a progress file.');
  const version = raw.version;
  if (isNum(version) && version > STATE_VERSION) {
    throw new Error(`This progress file is from a newer version of the app (format ${version}). Update the app to open it.`);
  }
  const progress: AppState['progress'] = {};
  if (version === 1) {
    // v1 stored Japanese progress at the top level.
    progress.ja = normalizeProgress({ cards: raw.cards, script: raw.kana, grammar: raw.grammar, activity: raw.activity });
  } else {
    for (const id of LANG_IDS) if (isRecord(raw.progress) && id in raw.progress) progress[id] = normalizeProgress(raw.progress[id]);
  }
  if (!progress.ja) progress.ja = emptyProgress();
  const out: AppState = { version: 2, settings: normalizeSettings(raw.settings), progress };
  if (typeof raw.notifiedOn === 'string' && DAY_RE.test(raw.notifiedOn)) out.notifiedOn = raw.notifiedOn;
  return out;
}
