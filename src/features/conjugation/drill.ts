import type { ScriptStat } from '../../lib/types';
import type { ConjugationEngine, DrillWord, FormDef, Step } from './types';

/**
 * Drill logic, free of React: which word and form to ask next (weak forms more often), the multiple-choice
 * options, and the per-form score kept in the saved progress.
 */

export type FormStats = Record<string, ScriptStat>;

export interface Question {
  word: DrillWord;
  form: FormDef;
}

/** Forms practised at a step: each step adds to the ones before it, so earlier forms keep coming back. */
export function formsForStep(forms: readonly FormDef[], step: Step): FormDef[] {
  return forms.filter((f) => f.step <= step);
}

/** Share of right answers, smoothed so one early miss does not mark a form as weak forever. */
export function accuracy(stat: ScriptStat | undefined): number {
  return ((stat?.correct ?? 0) + 1) / ((stat?.seen ?? 0) + 2);
}

/** A form counts as weak after a few tries with under 70% right. */
export const WEAK_AFTER = 4;
export const WEAK_BELOW = 0.7;
export const isWeak = (stat: ScriptStat | undefined): boolean =>
  !!stat && stat.seen >= WEAK_AFTER && stat.correct / stat.seen < WEAK_BELOW;

/** How often a form is picked: weak forms up to three times as often as mastered ones. */
export const formWeight = (stat: ScriptStat | undefined): number => 1 + 2 * (1 - accuracy(stat));

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rand: () => number): T {
  const total = items.reduce((sum, t) => sum + weight(t), 0);
  let r = rand() * total;
  for (const t of items) {
    r -= weight(t);
    if (r < 0) return t;
  }
  return items[items.length - 1];
}

/**
 * The next question: a form chosen with more weight on weak ones, then a word that has that form. Words from
 * `preferred` (the learner's level) are used when any of them fit. Never repeats the previous question when
 * something else is possible. Null when nothing can be asked.
 */
export function pickQuestion(
  engine: ConjugationEngine, step: Step, stats: FormStats, preferred: ReadonlySet<string>, previous: Question | null,
  rand: () => number = Math.random,
): Question | null {
  const forms = formsForStep(engine.forms, step);
  const levelWords = engine.words.filter((w) => preferred.has(w.id));
  const pool = levelWords.length ? levelWords : engine.words;
  const candidates = (form: FormDef) => pool.filter((w) => form.kinds.includes(w.kind) && engine.conjugate(w, form.id) !== null);
  const usable = forms.filter((f) => candidates(f).length > 0);
  if (!usable.length) return null;
  const form = weightedPick(usable, (f) => formWeight(stats[f.id]), rand);
  let words = candidates(form);
  if (previous && previous.form.id === form.id && words.length > 1) words = words.filter((w) => w.id !== previous.word.id);
  const word = words[Math.min(words.length - 1, Math.floor(rand() * words.length))];
  return { word, form };
}

/** Four options in the phonetic script: the answer and three wrong ones, the likeliest mistakes first. */
export function choices(answer: string, distractors: readonly string[], rand: () => number = Math.random): string[] {
  // The first few distractors are wrong-rule forms, the most useful ones; take three of the first six.
  const wrong = shuffle(distractors.slice(0, 6), rand).slice(0, 3);
  return shuffle([answer, ...wrong], rand);
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Stats after one answer. */
export function recordAnswer(stats: FormStats, formId: string, correct: boolean): FormStats {
  const cur = stats[formId] ?? { seen: 0, correct: 0 };
  return { ...stats, [formId]: { seen: cur.seen + 1, correct: cur.correct + (correct ? 1 : 0) } };
}
