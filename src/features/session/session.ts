import type { PronTarget } from '../../lib/store';
import type { StoredCard } from '../../lib/types';
import { dueIds } from '../../lib/srs';
import { addDays } from '../../lib/dates';
import { pickSentence, sentenceTarget, type Sentence } from '../../lib/sentences';
import { answerOptions, type ListenItem } from '../listening/quiz';
import { cardsLeft, newCardsSeen, reviewReducer, startRun, type ReviewAction, type ReviewRun } from '../flashcards/review';

/**
 * "Study now": one calm daily session that runs the existing parts in order. Cards (due reviews first, then new
 * cards up to the daily limit), one listening question, one sentence to say, then a short summary.
 * This file is the pure model: which step comes next, what gets skipped and why, and what the summary says.
 */

export type StepId = 'cards' | 'listen' | 'speak';
export const STEPS: readonly StepId[] = ['cards', 'listen', 'speak'];
export const STEP_LABEL: Record<StepId, string> = { cards: 'Cards', listen: 'Listening', speak: 'Speaking' };

/**
 * Why a step did not run. noCards: nothing due and no new cards left today. noContent: nothing at this level.
 * noAudio: no voice can speak. speech*: the pronunciation check is not available (web browser, unsupported system,
 * not downloaded, could not be read). byUser: the learner chose to skip.
 */
export type SkipReason = 'noCards' | 'noContent' | 'noAudio' | 'speechWeb' | 'speechUnsupported' | 'speechMissing' | 'speechFailed' | 'byUser';

/** Cards in one session at most, so a pile of overdue reviews still fits in about 15 minutes. */
export const SESSION_CARD_CAP = 75;
/** Rough time per part, for the "about N minutes" estimate. */
const SECONDS_PER_CARD = 10;
const LISTEN_SECONDS = 45;
const SPEAK_SECONDS = 75;

export interface CardPlan { due: string[]; newCards: string[]; leftOver: number }

/** Due reviews first (oldest first), then new cards, up to `cap` cards in all; what does not fit is counted. */
export function planCards(due: readonly string[], newCards: readonly string[], cap = SESSION_CARD_CAP): CardPlan {
  const d = due.slice(0, cap);
  const n = newCards.slice(0, Math.max(0, cap - d.length));
  return { due: d, newCards: n, leftOver: due.length + newCards.length - d.length - n.length };
}

/** Whole minutes, at least 1. */
export function estimateMinutes(cards: number, withListen = true, withSpeak = true): number {
  const seconds = cards * SECONDS_PER_CARD + (withListen ? LISTEN_SECONDS : 0) + (withSpeak ? SPEAK_SECONDS : 0);
  return Math.max(1, Math.round(seconds / 60));
}

export interface ListenQuestion { item: ListenItem; options: string[] }

export interface SessionState {
  step: StepId | 'summary';
  run: ReviewRun;
  /** Cards that did not fit into this session (they wait on Flashcards). */
  leftOver: number;
  listen: ListenQuestion | null;
  listenAnswer: { ok: boolean } | null;
  speak: PronTarget | null;
  speakScore: number | null;
  skipped: Partial<Record<StepId, SkipReason>>;
  /** An extra round after the day's session: cards only, no listening or speaking. */
  cardsOnly?: boolean;
}

export type SessionAction =
  | { type: 'card'; action: ReviewAction }
  | { type: 'answered'; ok: boolean }
  | { type: 'spoken'; score: number }
  /** Leave the current step (after its answer or score, or to stop the cards early). */
  | { type: 'next' }
  | { type: 'skip'; reason: SkipReason; /** Only skip if this is still the current step (an effect can fire twice). */ step?: StepId }
  /** Coming back to an unfinished session: the cards are taken again from the live queue. */
  | { type: 'refreshCards'; plan: CardPlan };

export interface SessionInputs {
  due: readonly string[];
  newCards: readonly string[];
  listenPool: readonly ListenItem[];
  sentences: readonly Sentence[];
  /** Written forms of this session's cards, so the sentence to say can practice one of them. */
  sessionWords: readonly string[];
  rng: () => number;
  cap?: number;
  cardsOnly?: boolean;
}

export function createSession(i: SessionInputs): SessionState {
  const plan = planCards(i.due, i.newCards, i.cap);
  const item = i.listenPool.length ? i.listenPool[Math.floor(i.rng() * i.listenPool.length)] : null;
  const sentence = pickSentence([...i.sentences], i.sessionWords, i.rng);
  const s: SessionState = {
    step: 'cards',
    run: startRun(plan.due, plan.newCards),
    leftOver: plan.leftOver,
    listen: item ? { item, options: answerOptions(item, i.listenPool, i.rng) } : null,
    listenAnswer: null,
    speak: sentence ? sentenceTarget(sentence) : null,
    speakScore: null,
    skipped: {},
    ...(i.cardsOnly ? { cardsOnly: true } : {}),
  };
  return settle(s);
}

/** Moves past steps that cannot run (no cards left, nothing to listen to or say) until one can, or the summary. */
function settle(s: SessionState): SessionState {
  let out = s;
  while (out.step !== 'summary') {
    if (out.step === 'cards') {
      if (cardsLeft(out.run) > 0) break;
      // Cards all done is a normal finish; no cards at all is worth a note.
      out = advance(out, out.run.rated ? undefined : 'noCards');
    } else if (out.step === 'listen' ? !out.listen : !out.speak) {
      out = advance(out, 'noContent');
    } else break;
  }
  return out;
}

/** The steps this session runs: just the cards in a cards-only round. Progress, status and announcements all read this. */
export const stepsOf = (s: Pick<SessionState, 'cardsOnly'>): readonly StepId[] => (s.cardsOnly ? ['cards'] : STEPS);

function nextStep(s: SessionState, step: StepId): StepId | 'summary' {
  return stepsOf(s).find((x) => STEPS.indexOf(x) > STEPS.indexOf(step)) ?? 'summary';
}

/** Moves on from the current step; `reason` marks it as skipped. */
function advance(s: SessionState, reason?: SkipReason): SessionState {
  if (s.step === 'summary') return s;
  const skipped = reason ? { ...s.skipped, [s.step]: reason } : s.skipped;
  return { ...s, step: nextStep(s, s.step), skipped };
}

export function sessionReducer(s: SessionState, a: SessionAction): SessionState {
  switch (a.type) {
    case 'card': {
      if (s.step !== 'cards') return s;
      const run = reviewReducer(s.run, a.action);
      // After the last card the session carries on to listening by itself.
      return settle({ ...s, run });
    }
    case 'answered':
      return s.step === 'listen' && !s.listenAnswer ? { ...s, listenAnswer: { ok: a.ok } } : s;
    case 'spoken':
      // Every attempt counts in the study record; the summary shows the best one.
      return s.step === 'speak' ? { ...s, speakScore: Math.max(s.speakScore ?? 0, a.score) } : s;
    case 'next':
      return settle(advance(s));
    case 'skip':
      if (a.step && a.step !== s.step) return s;
      return settle(advance(s, a.reason));
    case 'refreshCards': {
      if (s.step !== 'cards') return s;
      const run: ReviewRun = { ...startRun(a.plan.due, a.plan.newCards), rated: s.run.rated, remembered: s.run.remembered, seen: s.run.seen, newIds: [...new Set([...s.run.newIds, ...a.plan.newCards])] };
      return settle({ ...s, run, leftOver: a.plan.leftOver });
    }
  }
}

/**
 * After a finished session, whether the next round is cards only. Only when listening and speaking are settled:
 * done, skipped by the learner, or with nothing to play at their level. A step skipped because something is not set
 * up (no voice, no speech check) is offered again once it is.
 */
export function wantsCardsOnlyRound(s: SessionState): boolean {
  if (s.cardsOnly) return true;
  const settled = (done: boolean, reason?: SkipReason) => done || reason === 'byUser' || reason === 'noContent';
  return settled(!!s.listenAnswer, s.skipped.listen) && settled(s.speakScore !== null, s.skipped.speak);
}

/** True once the learner has done anything in this session (worth offering "Continue"). */
export const hasProgress = (s: SessionState): boolean =>
  s.run.rated > 0 || !!s.listenAnswer || s.speakScore !== null || Object.values(s.skipped).includes('byUser');

/** Steps for the progress list: done, skipped, current or still to come. */
export type StepStatus = 'done' | 'skipped' | 'current' | 'todo';
export function stepStatus(s: SessionState, step: StepId): StepStatus {
  if (s.skipped[step]) return 'skipped';
  if (s.step === step) return 'current';
  const steps = stepsOf(s);
  if (s.step === 'summary' || steps.indexOf(step) < steps.indexOf(s.step)) return 'done';
  return 'todo';
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const percent = (part: number, whole: number) => Math.round((100 * part) / whole);

export interface Summary {
  /** What was done, one short line each. */
  done: string[];
  /** Share of right answers (cards remembered and the listening answer), or null when nothing was answered. */
  accuracy: number | null;
  /** One line per part that was answered. */
  details: string[];
  /** A kind word that fits the result. */
  encouragement: string;
}

export function summarize(s: SessionState): Summary {
  const { run } = s;
  const fresh = newCardsSeen(run);
  const reviewed = run.seen.length - fresh;
  const done: string[] = [];
  if (reviewed) done.push(`Reviewed ${plural(reviewed, 'card')}`);
  if (fresh) done.push(`Studied ${plural(fresh, 'new card')}`);
  if (s.listenAnswer) done.push('Answered a listening question');
  if (s.speakScore !== null) done.push('Said a sentence out loud');

  const details: string[] = [];
  if (run.rated) details.push(`Cards: remembered ${run.remembered} of ${run.rated} (${percent(run.remembered, run.rated)}%)`);
  if (s.listenAnswer) details.push(`Listening: ${s.listenAnswer.ok ? 'right' : 'not this time'}`);
  if (s.speakScore !== null) details.push(`Speaking: ${s.speakScore} of 100`);

  const answered = run.rated + (s.listenAnswer ? 1 : 0);
  const right = run.remembered + (s.listenAnswer?.ok ? 1 : 0);
  const accuracy = answered ? percent(right, answered) : null;
  const encouragement = accuracy === null
    ? (done.length ? 'Nice work. Saying things out loud is how they start to feel natural.' : 'Nothing to answer this time, and that is fine. Come back tomorrow.')
    : accuracy >= 80 ? 'You remembered most of it. Well done.'
      : accuracy >= 50 ? 'Good work. The ones you missed come back soon, and that is how they stick.'
        : 'Hard days count too. Missed cards come back soon, so they get easier each time.';
  return { done, accuracy, details, encouragement };
}

export interface SkipNote { text: string; fix?: 'audio' | 'speech' }

/** Why a step was skipped, in plain words, and what would fix it. */
export function skipNote(step: StepId, reason: SkipReason): SkipNote {
  switch (reason) {
    case 'noCards': return { text: 'Cards: nothing was due, and today\'s new cards were already done.' };
    case 'noContent': return { text: step === 'listen' ? 'Listening: there was nothing to listen to at your level.' : 'Speaking: there was no sentence to say at your level.' };
    case 'noAudio': return { text: 'Listening was skipped because no voice is available yet. The free offline voice fixes that.', fix: 'audio' };
    case 'speechWeb': return { text: 'Speaking was skipped: the speech check works in the desktop app.' };
    case 'speechUnsupported': return { text: 'Speaking was skipped: the speech check needs Windows (x64).' };
    case 'speechMissing': return { text: 'Speaking was skipped because the speech check is not set up yet. It takes one download.', fix: 'speech' };
    case 'speechFailed': return { text: 'Speaking was skipped because the speech check could not start.', fix: 'speech' };
    case 'byUser': return { text: step === 'cards' ? 'You stopped the cards early. The rest wait on Flashcards.' : `You skipped ${STEP_LABEL[step].toLowerCase()}.` };
  }
}

/** Reviews due by the end of tomorrow (including any still due today). */
export function reviewsDueTomorrow(cards: Record<string, StoredCard>, now: Date = new Date()): number {
  const end = addDays(now, 2); // local midnight at the start of the day after tomorrow
  return dueIds(cards, new Date(end.getTime() - 1)).length;
}
