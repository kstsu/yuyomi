import type { ComponentType, ReactNode } from 'react';
import type { ProgressFacts } from '../lib/milestones';
import type { AppState, LangId, LangProgress, Kanji, Level, Vocab } from '../lib/types';

/** Exam level, e.g. JLPT N5 (rank 5) or TOPIK 1. */
export interface ExamLevel { rank: number; label: string }

export interface LearnerLevel {
  id: Level;
  label: string;
  description: string;
  /** Exam ranks whose content is included at this learner level. */
  exams: number[];
  /** Defaults applied when the user picks this level. */
  showRomanization: boolean;
  showReadingAid: boolean;
}

export interface GrammarExample { ja: string; r: string; en: string }
export interface GrammarQuiz { q: string; answer: string; options: string[]; en: string }
export interface GrammarLesson { id: string; title: string; pattern: string; explanation: string; examples: GrammarExample[]; quiz: GrammarQuiz[] }

/** Generic view of an SRS card, rendered by the shared flashcard UI. */
export interface CardView {
  front: string;
  frontLarge?: boolean;
  word: string;
  reading: string;
  meaning: string;
  example?: { text: string; reading?: string; en: string };
  /** Language-specific extras on the back (e.g. kanji readings + stroke order). */
  extra?: ReactNode;
  speak: string;
  /** Vocabulary id for the pitch accent lookup (Japanese words only). */
  pitchId?: string;
  /** Written form for native-recording lookup. */
  speakKey?: string;
  /** The learner's own card: shown as written, with no reading aid or romanization unless it has a reading. */
  plain?: boolean;
  /** The learner's own notes on the card, shown under the answer. */
  notes?: string;
}

export interface Deck { id: string; label: string; cardIds: (level: Level) => string[] }

export interface PathStage {
  id: string;
  title: string;
  why: string;
  today: string[];
  /** A generic page id or a language module id. */
  page: string;
  cta: string;
  progress: (p: LangProgress, s: AppState) => { value: number; max: number };
}

export interface Faq { q: string; a: string }

/** A language-specific page (script trainer, kanji browser…) added to the Study section of the rail. */
export interface LangModule { id: string; label: string; component: ComponentType }

export interface PronItem { text: string; reading: string; meaning?: string }

export interface LanguageConfig {
  id: LangId;
  name: string;
  nativeName: string;
  available: boolean;
  scripts: string[];
  examName: string;
  exams: ExamLevel[];
  levels: LearnerLevel[];
  ttsLocale: string;
  whisperLanguage: string;
  /** Labels for the generic toggles. */
  romanizationLabel: string;
  readingAidLabel: string;
  /** Pronunciation scoring: normalize to a phonetic script and split into units (morae / syllables). */
  normalize: (text: string) => string;
  toUnits: (normalized: string) => string[];
  romanize: (reading: string) => string;
  /** Optional pronunciation hint shown with the reading aid (ko: [한궁말] for 한국말). */
  pronunciationHint?: (word: string) => string | null;
  /** Convert typed input (e.g. romaji) to the native phonetic script. */
  toNativeInput: (input: string) => string;
  /**
   * Optional: rewrite a speech-recognition transcript into the phonetic script before scoring (ja: kanji to kana,
   * using the target's own reading and the vocabulary). Languages written as they sound leave it out.
   */
  readTranscript?: (transcript: string, target: PronItem) => string;
  vocab: Vocab[];
  vocabFor: (level: Level) => Vocab[];
  decks: Deck[];
  cardView: (cardId: string) => CardView | null;
  vocabCardId: (v: Vocab) => string;
  grammar: GrammarLesson[];
  /** Extra items for pronunciation practice (greetings, single characters…). */
  pronunciationPool: () => PronItem[];
  path: PathStage[];
  /** Plain-English intro shown above the path (e.g. why kana before kanji). */
  pathIntro: ReactNode;
  faq: Faq[];
  modules: LangModule[];
  stats: (p: LangProgress) => [string, string][];
  /** What the learner has learned, for milestones (see lib/milestones.ts). */
  progressFacts: (p: LangProgress) => ProgressFacts;
  /** Kanji data, for languages that have it (search). */
  kanji?: Kanji[];
  /** Shown when the OS has no TTS voice for this language. */
  voiceHelp: string;
  credits: ReactNode;
}
