import { useSyncExternalStore } from 'react';
import { dayKey } from '../../lib/dates';
import type { SessionState } from './session';

/**
 * Today's Study now session, kept in memory while the app runs, so leaving the page halfway (to look something up)
 * and coming back continues where it stopped. Everything learned is saved the moment it happens (ratings, answers,
 * attempts go through the normal store), so nothing is lost if the app closes; only the place in the session is.
 * One session per language and day.
 */
interface Entry { key: string; state: SessionState }

let entry: Entry | null = null;
const listeners = new Set<() => void>();

export const sessionKey = (lang: string, day: string) => `${lang}:${day}`;

/** A session belongs to the day in its key; once that day is over it is no longer today's session. */
const isToday = (key: string) => key.endsWith(`:${dayKey()}`);

export function rememberSession(key: string, state: SessionState): void {
  // A page left open past midnight still holds yesterday's key: its session is not today's, so drop it.
  if (!isToday(key)) { forgetSession(); return; }
  if (entry?.key === key && entry.state === state) return;
  entry = { key, state };
  listeners.forEach((l) => l());
}

export function recalledSession(key: string): SessionState | null {
  return entry?.key === key && isToday(key) ? entry.state : null;
}

export function forgetSession(): void {
  if (!entry) return;
  entry = null;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The remembered session for this language and day, or null. Re-renders when it changes. */
export function useRememberedSession(key: string): SessionState | null {
  return useSyncExternalStore(subscribe, () => recalledSession(key));
}
