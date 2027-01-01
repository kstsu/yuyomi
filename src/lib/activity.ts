import { addDays, dayKey, parseDayKey } from './dates';
import type { DayActivity, Settings } from './types';

/** Activity score for a day = reviews + lessons + pronunciation attempts + journal sentences + stories read + minutes studied. */
export function activityCount(d: DayActivity | undefined): number {
  if (!d) return 0;
  return d.reviews + d.lessons + d.pron + (d.writing ?? 0) + (d.reading ?? 0) + Math.floor(d.seconds / 60);
}

export function goalMet(d: DayActivity | undefined, goal: Pick<Settings, 'dailyGoalReviews' | 'dailyGoalMinutes'>): boolean {
  return (d?.reviews ?? 0) >= goal.dailyGoalReviews || Math.floor((d?.seconds ?? 0) / 60) >= goal.dailyGoalMinutes;
}

export interface HeatCell {
  key: string;
  date: Date;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  inRange: boolean;
}

export interface Heatmap {
  weeks: HeatCell[][]; // columns; each has 7 cells Sun..Sat
  months: { label: string; col: number }[];
  max: number;
  total: number;
}

/** GitHub-style intensity: quartiles relative to the busiest day in range. */
export function levelFor(count: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || max <= 0) return 0;
  const r = count / max;
  if (r <= 0.25) return 1;
  if (r <= 0.5) return 2;
  if (r <= 0.75) return 3;
  return 4;
}

/** Build a year heatmap ending at `end` (inclusive), covering `days` days, columns start on Sunday. */
export function buildHeatmap(activity: Record<string, DayActivity>, end: Date = new Date(), days = 365): Heatmap {
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const first = addDays(last, -(days - 1));
  const gridStart = addDays(first, -first.getDay());
  const gridEnd = addDays(last, 6 - last.getDay());
  const cells: HeatCell[] = [];
  let max = 0, total = 0;
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
    const key = dayKey(d);
    const inRange = d >= first && d <= last;
    const count = inRange ? activityCount(activity[key]) : 0;
    if (inRange) { max = Math.max(max, count); total += count; }
    cells.push({ key, date: d, count, level: 0, inRange });
  }
  for (const c of cells) c.level = levelFor(c.count, max);
  const weeks: HeatCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const months: { label: string; col: number }[] = [];
  let lastMonth = -1;
  weeks.forEach((w, col) => {
    const firstOfMonth = w.find((c) => c.inRange && c.date.getDate() <= 7 && c.date.getMonth() !== lastMonth);
    const m = (firstOfMonth ?? (col === 0 ? w.find((c) => c.inRange) : undefined))?.date.getMonth();
    if (m !== undefined && m !== lastMonth) {
      // avoid a cramped label in the very first partial column
      months.push({ label: new Date(2000, m, 1).toLocaleString('en-US', { month: 'short' }), col });
      lastMonth = m;
    }
  });
  return { weeks, months, max, total };
}

export interface Streak {
  current: number;
  longest: number;
}

/**
 * Streak = consecutive days with any activity. The current streak stays alive
 * if today has no activity yet but yesterday did.
 */
export function computeStreak(activity: Record<string, DayActivity>, today: Date = new Date()): Streak {
  const active = Object.keys(activity).filter((k) => activityCount(activity[k]) > 0).sort();
  let longest = 0, run = 0;
  let prev: Date | null = null;
  for (const k of active) {
    const d = parseDayKey(k);
    run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  const set = new Set(active);
  let cursor = set.has(dayKey(today)) ? today : addDays(today, -1);
  let current = 0;
  while (set.has(dayKey(cursor))) { current++; cursor = addDays(cursor, -1); }
  return { current, longest };
}

/** Build a month calendar grid (weeks × 7, nulls for padding days). */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const daysIn = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array(first.getDay()).fill(null);
  for (let d = 1; d <= daysIn; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7) cells.push(null);
  const out: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
  return out;
}

/** Combine several languages' activity into one map (for the "all languages" heatmap). */
export function mergeActivity(maps: Record<string, DayActivity>[]): Record<string, DayActivity> {
  const out: Record<string, DayActivity> = {};
  for (const m of maps) for (const [k, d] of Object.entries(m)) {
    const c = out[k] ?? { reviews: 0, lessons: 0, pron: 0, seconds: 0, newCards: 0, writing: 0 };
    const merged: DayActivity = {
      reviews: c.reviews + d.reviews, lessons: c.lessons + d.lessons, pron: c.pron + d.pron, seconds: c.seconds + d.seconds,
      newCards: c.newCards + d.newCards, writing: c.writing + (d.writing ?? 0),
    };
    const learned = [...(c.learned ?? []), ...(d.learned ?? [])];
    if (learned.length) merged.learned = learned;
    const reading = (c.reading ?? 0) + (d.reading ?? 0);
    if (reading) merged.reading = reading;
    out[k] = merged;
  }
  return out;
}
