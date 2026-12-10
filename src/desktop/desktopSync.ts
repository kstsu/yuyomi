/**
 * What the main window tells the native side (src-tauri/src/desktop): the desktop settings, and a small summary of
 * study state for the nudge and reminder scheduler. Pure functions, so they can be tested without Tauri.
 */
import type { AppState, Level, Settings, StoredCard } from '../lib/types';
import type { Deck } from '../languages/types';
import { dayKey } from '../lib/dates';
import { parseCustomCardId } from '../lib/customIds';

/** Same cap as MAX_DUE_TIMES in src-tauri/src/desktop/mod.rs. */
export const MAX_DUE_TIMES = 5000;

export interface DesktopConfig {
  quickReview: { enabled: boolean; hotkey: string };
  lookup: { enabled: boolean; hotkey: string };
  nudges: { enabled: boolean; maxPerDay: number; gapMinutes: number; quietStart: string; quietEnd: string };
  reminder: { enabled: boolean; time: string; goalReviews: number; goalMinutes: number };
  /** So the mini window opens in the same colors as the app, before it hears from the main window. */
  appearance: { theme: string; accent: string; language: string };
}

export interface StudyStatus {
  /** When each card of the active language (in the Flashcards decks at the chosen level) is due, epoch ms, sorted. */
  dueAt: number[];
  day: string;
  /** Answers today across all languages (the reminder's goal counts them all, as the Today page does). */
  reviewsToday: number;
  reminderSentOn: string | null;
}

export function desktopConfig(s: Settings): DesktopConfig {
  return {
    quickReview: { enabled: s.quickReviewEnabled, hotkey: s.quickReviewHotkey },
    lookup: { enabled: s.lookupEnabled, hotkey: s.lookupHotkey },
    nudges: { enabled: s.nudgesEnabled, maxPerDay: s.nudgesMaxPerDay, gapMinutes: s.nudgesGapMinutes, quietStart: s.quietStart, quietEnd: s.quietEnd },
    reminder: { enabled: s.reminderEnabled, time: s.reminderTime, goalReviews: s.dailyGoalReviews, goalMinutes: s.dailyGoalMinutes },
    appearance: { theme: s.theme, accent: s.accent, language: s.language },
  };
}

/**
 * Due times of the cards quick review could show (the same set the Flashcards page reviews): built-in decks, plus
 * the learner's own decks in `ownDecks` (those turned on), told apart by the deck in the card id.
 */
export function dueTimes(cards: Record<string, StoredCard>, decks: Deck[], level: Level, ownDecks: ReadonlySet<string> = new Set()): number[] {
  const inDeck = new Set(decks.flatMap((d) => d.cardIds(level)));
  const studied = (id: string) => inDeck.has(id) || ownDecks.has(parseCustomCardId(id)?.deck ?? '');
  const out: number[] = [];
  for (const [id, c] of Object.entries(cards)) {
    if (!studied(id)) continue;
    const t = Date.parse(c.due);
    if (Number.isFinite(t)) out.push(t);
  }
  out.sort((a, b) => a - b);
  return out.length > MAX_DUE_TIMES ? out.slice(0, MAX_DUE_TIMES) : out;
}

export function reviewsOn(state: AppState, day: string): number {
  return Object.values(state.progress).reduce((n, p) => n + (p?.activity[day]?.reviews ?? 0), 0);
}

export function studyStatus(state: AppState, dueAt: number[], now: Date = new Date()): StudyStatus {
  const day = dayKey(now);
  return { dueAt, day, reviewsToday: reviewsOn(state, day), reminderSentOn: state.notifiedOn ?? null };
}
