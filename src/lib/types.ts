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
  /** Japanese only: draw the pitch accent line over vocabulary readings. */
  showPitch: boolean;
  whisperModel: 'base' | 'small';
  /** auto = native recording → offline voice engine → OS voice; engine = skip native recordings; system = OS voices only. */
  audioSource: 'auto' | 'engine' | 'system';
  /** Offline voice engine speaker per language (0-9). */
  voices: Partial<Record<LangId, number>>;
  onboarded: boolean;
  /** Color theme: follow the operating system, or force dark / light. */
  theme: Theme;
  /** How the menu names its areas: one Japanese or Korean word each (English on hover), or English words. */
  menuLabels: MenuLabels;
  /** The one accent color, "#rrggbb" (ink, meaning no color, by default). Everything tinted derives from it. */
  accent: string;
  /** Study record drawing: plain squares or round seals (stamps). */
  heatmapStyle: HeatmapStyle;
  /** Soft feedback sounds (synthesized, see lib/sounds.ts). */
  sounds: boolean;
  /** Sound volume, 0-100. */
  soundVolume: number;
  /** Desktop: quick review from any app with a global hotkey (canonical spelling, see lib/hotkeys.ts). */
  quickReviewEnabled: boolean;
  quickReviewHotkey: string;
  /** Desktop: look up the selected word in any app with a global hotkey. */
  lookupEnabled: boolean;
  lookupHotkey: string;
  /** Desktop: occasional notifications while cards are due and the user is at the PC (off by default). */
  nudgesEnabled: boolean;
  /** 1-12 nudges a day at most. */
  nudgesMaxPerDay: number;
  /** 15-720 minutes between two notifications at least. */
  nudgesGapMinutes: number;
  /** Quiet hours "HH:MM" (may wrap past midnight; equal times = no quiet hours). */
  quietStart: string;
  quietEnd: string;
  /** Typing Japanese/Korean answers: the built-in converter (romaji to kana, romanization to Hangul) or the system keyboard. */
  typingConverter: boolean;
}

export type Theme = 'system' | 'dark' | 'light';
export type HeatmapStyle = 'squares' | 'stamps';
export type MenuLabels = 'characters' | 'english';

export interface DayActivity {
  reviews: number;
  lessons: number;
  pron: number;
  seconds: number;
  newCards: number;
  /** Journal sentences written (one per day). */
  writing: number;
  /** Characters and words first learned that day (newest last, capped), shown on the study record. */
  learned?: string[];
  /** Graded reading stories finished that day (absent on days without one). */
  reading?: number;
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
  /** One sentence a day in the target language, keyed by day "YYYY-MM-DD". */
  journal: Record<string, JournalEntry>;
  /** Mistakes notebook: items answered wrong, newest first, capped (see lib/notebook.ts). */
  mistakes: Mistake[];
  /**
   * Milestones earned, id to the day first seen "YYYY-MM-DD" ("" when earned before this was recorded).
   * Missing until the first check, so it tells old saves from new ones (see lib/milestones.ts).
   */
  milestones?: Record<string, string>;
  /**
   * The learner's own decks (absent until the first one is made). Only the list lives here; the cards' text is
   * in a separate file per language (lib/deckStore.ts) and their schedules are in `cards` as "c:<deck>:<card>".
   */
  decks?: CustomDeck[];
  /** Conjugation drill score per form id ("te", "past"), so weak forms come up more often. */
  conjugation?: Record<string, ScriptStat>;
  /** Graded reading: story id → day it was last finished, "YYYY-MM-DD" (absent until a story is read). */
  read?: Record<string, string>;
}

/** One of the learner's own decks. */
export interface CustomDeck {
  /** 8 lowercase letters or digits (see lib/customIds.ts). */
  id: string;
  name: string;
  /** Off: the deck is kept but its cards are not studied or counted. */
  enabled: boolean;
  /** Number of cards, kept with the list so Today can count new cards without loading the deck. */
  size: number;
}

export interface JournalEntry {
  text: string;
}

export type MistakeSource = 'flashcards' | 'quiz' | 'listening' | 'grammar' | 'pronunciation' | 'conjugation';

export interface Mistake {
  /** Stable id: source + item, so the same miss is counted instead of listed twice. */
  id: string;
  /** Day of the latest miss, "YYYY-MM-DD". */
  date: string;
  source: MistakeSource;
  /** What was asked, in the target language (a word, a character, a sentence with a blank). */
  item: string;
  /** Reading of the item, when it differs from the written form. */
  reading?: string;
  /** The right answer (meaning, reading, or the missing word). */
  answer: string;
  /** What the learner answered, if anything. */
  given?: string;
  /** Extra context: a translation, a score. */
  note?: string;
  /** How many times it was missed. */
  count: number;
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
