import type { AppState, DayActivity, HeatmapStyle, JournalEntry, LangId, LangProgress, Level, MenuLabels, Mistake, ScriptStat, Settings, StoredCard, Theme } from './types';
import { DEFAULT_ACCENT, SEAL_RED, normalizeHex } from './color';
import { JOURNAL_MAX, LEARNED_PER_DAY, MISTAKES_CAP, MISTAKE_SOURCES } from './notebook';
import { MILESTONES_CAP, MILESTONE_ID_RE } from './milestones';
import { DEFAULT_LOOKUP_HOTKEY, DEFAULT_QUICK_HOTKEY, parseHotkey } from './hotkeys';
import { keepSchedule, normalizeCustomDecks } from './customDecks';
import { isRecord, MAX_VOICE, MAX_VOLUME } from './guards';

export const emptyDay = (): DayActivity => ({ reviews: 0, lessons: 0, pron: 0, seconds: 0, newCards: 0, writing: 0 });
export const emptyProgress = (): LangProgress => ({ cards: {}, script: {}, grammar: {}, activity: {}, journal: {}, mistakes: [] });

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
      showPitch: true,
      whisperModel: 'base',
      audioSource: 'auto',
      voices: { ja: 0, ko: 0 },
      onboarded: false,
      theme: 'dark',
      menuLabels: 'characters',
      accent: DEFAULT_ACCENT,
      heatmapStyle: 'squares',
      sounds: true,
      soundVolume: 60,
      quickReviewEnabled: true,
      quickReviewHotkey: DEFAULT_QUICK_HOTKEY,
      lookupEnabled: true,
      lookupHotkey: DEFAULT_LOOKUP_HOTKEY,
      // Off until the user asks for them: notifications nobody opted into are not gentle.
      nudgesEnabled: false,
      nudgesMaxPerDay: 3,
      nudgesGapMinutes: 90,
      quietStart: '22:00',
      quietEnd: '08:00',
      // On: most learners have no Japanese or Korean keyboard installed.
      typingConverter: true,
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
export const HEATMAP_STYLES: readonly HeatmapStyle[] = ['squares', 'stamps'];
export const MENU_LABELS: readonly MenuLabels[] = ['characters', 'english'];
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Highest save-file version this build understands. */
export const STATE_VERSION = 2;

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

/** Short display strings only (a character, a word): no empty or huge values. */
const shortText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max;

function normalizeDay(v: unknown): DayActivity | null {
  if (!isRecord(v)) return null;
  const d: DayActivity = {
    reviews: nonNeg(v.reviews), lessons: nonNeg(v.lessons), pron: nonNeg(v.pron), seconds: nonNeg(v.seconds), newCards: nonNeg(v.newCards),
    writing: nonNeg(v.writing),
  };
  const reading = nonNeg(v.reading);
  if (reading > 0) d.reading = reading;
  if (Array.isArray(v.learned)) {
    const learned = [...new Set(v.learned.filter((x): x is string => shortText(x, 40)))].slice(-LEARNED_PER_DAY);
    if (learned.length) d.learned = learned;
  }
  return d;
}

function normalizeJournalEntry(v: unknown): JournalEntry | null {
  if (!isRecord(v) || typeof v.text !== 'string') return null;
  const text = v.text.trim().slice(0, JOURNAL_MAX);
  return text ? { text } : null;
}

function normalizeMistake(v: unknown): Mistake | null {
  if (!isRecord(v)) return null;
  if (!MISTAKE_SOURCES.includes(v.source as Mistake['source'])) return null;
  if (!shortText(v.item, 300) || !shortText(v.answer, 300) || typeof v.date !== 'string' || !DAY_RE.test(v.date)) return null;
  const m: Mistake = {
    id: `${v.source}:${v.item}`,
    date: v.date,
    source: v.source as Mistake['source'],
    item: v.item,
    answer: v.answer,
    count: Math.max(1, Math.round(clampNum(v.count, 1, 1e6, 1))),
  };
  if (shortText(v.reading, 300)) m.reading = v.reading;
  if (shortText(v.given, 300)) m.given = v.given;
  if (shortText(v.note, 300)) m.note = v.note;
  return m;
}

/** Conjugation form ids are short lowercase words ("te", "adj-nai"). */
const FORM_ID_RE = /^[a-z0-9-]{1,40}$/;

/** Conjugation drill scores per form; undefined when there are none (older saves have no such field). */
function normalizeFormStats(v: unknown): Record<string, ScriptStat> | undefined {
  const out: Record<string, ScriptStat> = {};
  for (const [id, st] of safeEntries(v)) {
    if (!FORM_ID_RE.test(id) || !isRecord(st)) continue;
    const seen = Math.round(nonNeg(st.seen));
    out[id] = { seen, correct: Math.min(seen, Math.round(nonNeg(st.correct))) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Story ids are short slugs such as "ja-morning". */
const STORY_ID_RE = /^[a-z]{2}-[a-z0-9-]{1,40}$/;
/** At most this many read stories are kept (far more than ship; a damaged file cannot grow without bound). */
export const READ_CAP = 1000;

/** The read-stories record: valid story ids mapped to valid days; anything else is dropped. Undefined when empty. */
function normalizeRead(v: unknown): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  let n = 0;
  for (const [id, day] of safeEntries(v)) {
    if (n >= READ_CAP) break;
    if (!STORY_ID_RE.test(id) || typeof day !== 'string' || !DAY_RE.test(day)) continue;
    out[id] = day;
    n++;
  }
  return n ? out : undefined;
}

function normalizeProgress(v: unknown): LangProgress {
  const p = emptyProgress();
  if (!isRecord(v)) return p;
  // Own decks: a damaged list entry is dropped, and so are schedules of own cards whose deck is not listed.
  const decks = normalizeCustomDecks(v.decks);
  const deckIds = new Set(decks.map((d) => d.id));
  for (const [id, c] of safeEntries(v.cards)) {
    if (!keepSchedule(id, deckIds)) continue;
    const card = normalizeCard(c);
    if (card) p.cards[id] = card;
  }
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
  for (const [day, e] of safeEntries(v.journal)) {
    const entry = normalizeJournalEntry(e);
    if (entry && DAY_RE.test(day)) p.journal[day] = entry;
  }
  const conjugation = normalizeFormStats(v.conjugation);
  if (conjugation) p.conjugation = conjugation;
  const read = normalizeRead(v.read);
  if (read) p.read = read;
  if (Array.isArray(v.mistakes)) {
    const seen = new Set<string>();
    for (const raw of v.mistakes) {
      const m = normalizeMistake(raw);
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      p.mistakes.push(m);
      if (p.mistakes.length >= MISTAKES_CAP) break;
    }
  }
  if (isRecord(v.milestones)) {
    p.milestones = {};
    for (const [id, day] of safeEntries(v.milestones)) {
      if (Object.keys(p.milestones).length >= MILESTONES_CAP) break;
      if (MILESTONE_ID_RE.test(id) && typeof day === 'string' && (day === '' || DAY_RE.test(day))) p.milestones[id] = day;
    }
  }
  if (decks.length) p.decks = decks;
  return p;
}

/** A time of day as "HH:MM" (24 hours): quiet hours and the daily reminder. */
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const time = (v: unknown, fallback: string): string => (typeof v === 'string' && TIME_RE.test(v) ? v : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const hotkey = (v: unknown, fallback: string): string => { const r = parseHotkey(v); return r.ok ? r.hotkey : fallback; };

/** The two global hotkeys must differ; on a clash look-up gets a default that quick review doesn't use. */
function hotkeys(v: Record<string, unknown>): Pick<Settings, 'quickReviewHotkey' | 'lookupHotkey'> {
  const quickReviewHotkey = hotkey(v.quickReviewHotkey, DEFAULT_QUICK_HOTKEY);
  let lookupHotkey = hotkey(v.lookupHotkey, DEFAULT_LOOKUP_HOTKEY);
  if (lookupHotkey === quickReviewHotkey) lookupHotkey = quickReviewHotkey === DEFAULT_LOOKUP_HOTKEY ? DEFAULT_QUICK_HOTKEY : DEFAULT_LOOKUP_HOTKEY;
  return { quickReviewHotkey, lookupHotkey };
}

/**
 * Seal red was the default before ink. Files from that time have no menuLabels, so red there means "never changed"
 * and becomes the new default; red picked since then is kept.
 */
function savedAccent(v: Record<string, unknown>): string | null {
  const hex = normalizeHex(v.accent);
  return hex === SEAL_RED && v.menuLabels === undefined ? null : hex;
}

function normalizeSettings(v: unknown): Settings {
  const d = defaultState().settings;
  if (!isRecord(v)) return d;
  const voices: Settings['voices'] = {};
  if (isRecord(v.voices)) {
    for (const id of LANG_IDS) if (isNum(v.voices[id])) voices[id] = clampNum(Math.round(v.voices[id]), 0, MAX_VOICE, 0);
  }
  return {
    language: oneOf(v.language, LANG_IDS, d.language),
    level: oneOf(v.level, LEVELS, d.level),
    newPerDay: Math.round(clampNum(v.newPerDay, 0, 100, d.newPerDay)),
    dailyGoalMinutes: Math.round(clampNum(v.dailyGoalMinutes, 1, 240, d.dailyGoalMinutes)),
    dailyGoalReviews: Math.round(clampNum(v.dailyGoalReviews, 1, 1000, d.dailyGoalReviews)),
    reminderEnabled: typeof v.reminderEnabled === 'boolean' ? v.reminderEnabled : d.reminderEnabled,
    reminderTime: time(v.reminderTime, d.reminderTime),
    showRomaji: typeof v.showRomaji === 'boolean' ? v.showRomaji : d.showRomaji,
    showFurigana: typeof v.showFurigana === 'boolean' ? v.showFurigana : d.showFurigana,
    showPitch: typeof v.showPitch === 'boolean' ? v.showPitch : d.showPitch,
    whisperModel: oneOf(v.whisperModel, WHISPER_MODELS, d.whisperModel),
    audioSource: oneOf(v.audioSource, AUDIO_SOURCES, d.audioSource),
    voices: { ...d.voices, ...voices },
    onboarded: typeof v.onboarded === 'boolean' ? v.onboarded : d.onboarded,
    theme: oneOf(v.theme, THEMES, d.theme),
    menuLabels: oneOf(v.menuLabels, MENU_LABELS, d.menuLabels),
    accent: savedAccent(v) ?? d.accent,
    // Stamps were the default before squares, in the same files that had red as the default (see above).
    heatmapStyle: v.menuLabels === undefined ? d.heatmapStyle : oneOf(v.heatmapStyle, HEATMAP_STYLES, d.heatmapStyle),
    sounds: typeof v.sounds === 'boolean' ? v.sounds : d.sounds,
    soundVolume: Math.round(clampNum(v.soundVolume, 0, MAX_VOLUME, d.soundVolume)),
    quickReviewEnabled: bool(v.quickReviewEnabled, d.quickReviewEnabled),
    lookupEnabled: bool(v.lookupEnabled, d.lookupEnabled),
    ...hotkeys(v),
    nudgesEnabled: bool(v.nudgesEnabled, d.nudgesEnabled),
    nudgesMaxPerDay: Math.round(clampNum(v.nudgesMaxPerDay, 1, 12, d.nudgesMaxPerDay)),
    nudgesGapMinutes: Math.round(clampNum(v.nudgesGapMinutes, 15, 720, d.nudgesGapMinutes)),
    quietStart: time(v.quietStart, d.quietStart),
    quietEnd: time(v.quietEnd, d.quietEnd),
    typingConverter: bool(v.typingConverter, d.typingConverter),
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

/**
 * normalizeState for a file the user picked. Every exported file has a `progress` object (format 1 kept it at the
 * top level). Without this check any JSON object would pass as empty progress and replace everything.
 */
export function parseProgressFile(raw: unknown): AppState {
  if (!isRecord(raw) || (raw.version !== 1 && !isRecord(raw.progress))) throw new Error('This is not a progress file.');
  return normalizeState(raw);
}
