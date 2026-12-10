import { activityCount, computeStreak } from './activity';
import { addDays, dayKey, parseDayKey } from './dates';
import type { DayActivity, LangProgress } from './types';

/**
 * Milestones are worked out from saved progress, so people who already earned one see it. Only the day a
 * milestone was first seen is saved (LangProgress.milestones), so it stays earned and keeps its date.
 */

/** What a language reports about the learner; each language builds this from its own data (see LanguageConfig.progressFacts). */
export interface ProgressFacts {
  /** Writing-system goals, for example all hiragana. `title` is the finished sentence, e.g. "All 46 hiragana learned". */
  scripts: { id: string; title: string; learned: number; total: number }[];
  /** Words that have moved past the learning stage. */
  words: number;
  /** Grammar lessons finished (quiz completed at least once). */
  grammarDone: number;
}

export interface Milestone {
  id: string;
  title: string;
  /** Milestones on one track come in order (100 words, then 500); only the first unearned one is "next". */
  track: string;
  value: number;
  max: number;
  earned: boolean;
}

export const WORD_STEPS = [100, 500] as const;
export const STREAK_STEPS = [7, 30] as const;
/** Saved ids look like "script:hiragana", "words:100", "grammar:first", "streak:7". */
export const MILESTONE_ID_RE = /^[a-z][a-z0-9-]{0,19}:[a-z0-9-]{1,20}$/;
export const MILESTONES_CAP = 60;

const make = (id: string, title: string, track: string, value: number, max: number): Milestone => ({ id, title, track, value: Math.min(value, max), max, earned: value >= max });

export function evaluateMilestones(facts: ProgressFacts, longestStreak: number): Milestone[] {
  return [
    ...facts.scripts.map((s) => make(`script:${s.id}`, s.title, `script:${s.id}`, s.learned, s.total)),
    ...WORD_STEPS.map((n) => make(`words:${n}`, `${n} words learned`, 'words', facts.words, n)),
    make('grammar:first', 'First grammar lesson finished', 'grammar', facts.grammarDone, 1),
    ...STREAK_STEPS.map((n) => make(`streak:${n}`, `${n}-day streak`, 'streak', longestStreak, n)),
  ];
}

/** The first day on which a run of `n` days in a row with activity was completed, or undefined. */
export function streakReachedOn(activity: Record<string, DayActivity>, n: number): string | undefined {
  const days = Object.keys(activity).filter((k) => activityCount(activity[k]) > 0).sort();
  let run = 0;
  let prev: string | undefined;
  for (const k of days) {
    run = prev !== undefined && dayKey(addDays(parseDayKey(prev), 1)) === k ? run + 1 : 1;
    if (run >= n) return k;
    prev = k;
  }
  return undefined;
}

/** Days we can read straight from saved progress (the rest are dated when first seen). */
export function knownDates(p: LangProgress): Record<string, string> {
  const out: Record<string, string> = {};
  const lessonDays = Object.values(p.grammar).map((g) => g.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (lessonDays.length) out['grammar:first'] = lessonDays[0];
  for (const n of STREAK_STEPS) {
    const d = streakReachedOn(p.activity, n);
    if (d) out[`streak:${n}`] = d;
  }
  return out;
}

/**
 * The saved map with newly earned milestones added, or `saved` itself when nothing changed.
 * Dating: a day we can work out from progress wins. Otherwise a milestone seen on the very first check (saved is
 * undefined, so progress from before this feature) gets "" (earned, day unknown); later ones get `today`.
 */
export function recordMilestones(saved: Record<string, string> | undefined, milestones: Milestone[], known: Record<string, string>, today: string): Record<string, string> | undefined {
  const firstCheck = saved === undefined;
  let next = saved ?? {};
  let changed = firstCheck;
  for (const m of milestones) {
    if (!m.earned || m.id in next) continue;
    if (Object.keys(next).length >= MILESTONES_CAP) break;
    next = { ...next, [m.id]: known[m.id] ?? (firstCheck ? '' : today) };
    changed = true;
  }
  return changed ? next : saved;
}

export interface MilestoneView {
  earned: (Milestone & { date: string })[];
  /** Up to `limit` milestones still ahead, the closest first. */
  next: Milestone[];
}

/** What to show: earned (saved or just now) with their day ("" when unknown), and the nearest unearned one per track. */
export function milestoneView(saved: Record<string, string> | undefined, milestones: Milestone[], limit = 2): MilestoneView {
  const earned = milestones.filter((m) => m.earned || (saved && m.id in saved)).map((m) => ({ ...m, earned: true, date: saved?.[m.id] ?? '' }));
  const seenTracks = new Set<string>();
  const next: Milestone[] = [];
  for (const m of milestones) {
    if (earned.some((e) => e.id === m.id) || seenTracks.has(m.track)) continue;
    seenTracks.add(m.track);
    next.push(m);
  }
  next.sort((a, b) => b.value / b.max - a.value / a.max);
  return { earned: earned.sort((a, b) => (a.date || '0000').localeCompare(b.date || '0000')), next: next.slice(0, limit) };
}

export const longestStreak = (p: LangProgress): number => computeStreak(p.activity).longest;
