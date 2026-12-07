export type Level = 'beginner' | 'intermediate' | 'advanced';
export type LangId = 'ja' | 'ko';

export interface Settings {
  language: LangId;
  level: Level;
  newPerDay: number;
  dailyGoalMinutes: number;
  dailyGoalReviews: number;
  reminderEnabled: boolean;
  reminderTime: string; // "HH:MM"
  showRomaji: boolean; // "romanization" generically
  showFurigana: boolean; // "reading aids" generically
  whisperModel: 'base' | 'small';
  /** auto = native recording → offline voice engine → OS voice; engine = skip native recordings; system = OS voices only. */
  audioSource: 'auto' | 'engine' | 'system';
  /** Offline voice engine speaker per language (0-9). */
  voices: Partial<Record<LangId, number>>;
  onboarded: boolean;
  /** Color theme: follow the operating system, or force dark / light. */
  theme: Theme;
}

export type Theme = 'system' | 'dark' | 'light';

export interface DayActivity {
  reviews: number;
  lessons: number;
  pron: number;
  seconds: number;
  newCards: number;
}

/** FSRS card serialized for storage (dates as ISO strings). */
export interface StoredCard {
  due: string;
  stability: number;
  difficulty: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
}

export interface ScriptStat {
  seen: number;
  correct: number;
}

/** Everything learned for one language. Each language has its own SRS cards and activity. */
export interface LangProgress {
  cards: Record<string, StoredCard>;
  /** Per-character stats for script trainers (kana for ja, hangul later for ko). */
  script: Record<string, ScriptStat>;
  grammar: Record<string, { best: number; date: string }>;
  activity: Record<string, DayActivity>;
}

export interface AppState {
  version: 2;
  settings: Settings;
  progress: Partial<Record<LangId, LangProgress>>;
  notifiedOn?: string;
}

export interface Vocab {
  id: string;
  w: string;
  r: string;
  m: string;
  level: number;
  /** Example sentence: s = sentence, r = reading (kana for ja; same as s for ko), en = translation. */
  ex?: { s: string; r: string; en: string };
}

export interface Kanji {
  k: string;
  level: number;
  strokes: number;
  freq: number;
  meanings: string[];
  on: string[];
  kun: string[];
  examples: { w: string; r: string; m: string }[];
}

/** One openly licensed native-speaker recording (see scripts/audio-data.mjs). */
export interface NativeRecording {
  url: string;
  page: string;
  license: string;
  author: string;
  speaker: string;
  src: 'Lingua Libre' | 'Tatoeba';
  b?: number;
}
