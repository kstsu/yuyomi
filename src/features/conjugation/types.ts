/**
 * The language-neutral shape of a conjugation engine. Each language builds one from its vocabulary
 * (src/languages/<id>/conjugation/engine.ts); the drill page only talks to this interface.
 */

export type WordKind = 'verb' | 'adjective';

/** Practice steps: beginners start at 1 with the most useful forms. */
export type Step = 1 | 2 | 3;

export interface DrillWord {
  /** The vocabulary id (stable across sessions). */
  id: string;
  /** Dictionary form as written (食べる, 먹다). */
  word: string;
  /** Dictionary form in the phonetic script (たべる; the same as `word` for Korean). */
  reading: string;
  meaning: string;
  /** Exam level from the vocabulary list (JLPT 5/4, TOPIK grade 1/3). */
  level: number;
  kind: WordKind;
  /** The class shown to the learner, e.g. "Ichidan verb", "ㅂ irregular". */
  group: string;
}

export interface FormDef {
  id: string;
  /** Short name, e.g. "て form", "Past". */
  label: string;
  /** What the form means, in plain English. */
  hint: string;
  step: Step;
  /** Which words take this form (Korean adjectives take most verb endings). */
  kinds: readonly WordKind[];
}

export interface Conjugated {
  /** The answer as written (食べて, 먹어요). */
  written: string;
  /** The answer in the phonetic script (たべて). */
  reading: string;
  /** Every spelling counted as right (written, reading and standard alternatives). */
  accepted: string[];
  /** Why: the rule applied, ending with the result. */
  rule: string;
}

export interface Exclusion { word: string; reason: string }

export interface ConjugationEngine {
  forms: readonly FormDef[];
  /** Words that can be drilled with confidence. */
  words: readonly DrillWord[];
  /** Verbs and adjectives left out, with the reason (shown in the report and tests, not in the app). */
  excluded: readonly Exclusion[];
  /** The form of a word, or null when the form does not fit the word (the potential of ある). */
  conjugate(word: DrillWord, formId: string): Conjugated | null;
  /** Plausible wrong answers in the phonetic script, for multiple choice; never an accepted answer. */
  distractors(word: DrillWord, formId: string): string[];
}
