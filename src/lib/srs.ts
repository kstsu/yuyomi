import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import type { StoredCard } from './types';

export { Rating };
export type { Grade };

const scheduler = fsrs(generatorParameters({ enable_fuzz: true, request_retention: 0.9 }));

export function toStored(c: Card): StoredCard {
  return {
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review?.toISOString(),
  };
}

function toState(n: number): State {
  switch (n) {
    case 1: return State.Learning;
    case 2: return State.Review;
    case 3: return State.Relearning;
    default: return State.New;
  }
}

/** Typed field-by-field constructor (no `as Card` cast), so a change in ts-fsrs' Card shape fails to compile. */
export function fromStored(s: StoredCard): Card {
  const card: Card = {
    due: new Date(s.due),
    stability: s.stability,
    difficulty: s.difficulty,
    scheduled_days: s.scheduled_days,
    learning_steps: s.learning_steps,
    reps: s.reps,
    lapses: s.lapses,
    state: toState(s.state),
  };
  if (s.last_review) card.last_review = new Date(s.last_review);
  return card;
}

export function newCard(now: Date = new Date()): StoredCard {
  return toStored(createEmptyCard(now));
}

/** Apply a review; returns the updated card. */
export function review(card: StoredCard, rating: Grade, now: Date = new Date()): StoredCard {
  const res = scheduler.next(fromStored(card), now, rating);
  return toStored(res.card);
}

/** Preview the interval each rating would give, e.g. "10m", "3d". */
export function previewIntervals(card: StoredCard, now: Date = new Date()): Record<Grade, string> {
  const rec = scheduler.repeat(fromStored(card), now);
  const out = {} as Record<Grade, string>;
  for (const g of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[]) {
    out[g] = formatInterval(rec[g].card.due.getTime() - now.getTime());
  }
  return out;
}

export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d}d`;
  // Months up to 11 (a value that would round to 12 months is shown as years instead).
  const months = d / 30.4375;
  if (months < 11.5) return `${Math.round(months)}mo`;
  const years = d / 365.25;
  return `${years.toFixed(1).replace(/\.0$/, '')}y`;
}

export function isDue(card: StoredCard, now: Date = new Date()): boolean {
  return new Date(card.due).getTime() <= now.getTime();
}

/** Due card ids sorted by due date (oldest first). */
export function dueIds(cards: Record<string, StoredCard>, now: Date = new Date()): string[] {
  return Object.entries(cards)
    .filter(([, c]) => isDue(c, now))
    .sort((a, b) => a[1].due.localeCompare(b[1].due))
    .map(([id]) => id);
}

/** A card counts as "learned" once it has graduated past the learning state; lapsed (relearning) cards still count. */
export function isLearned(card: StoredCard | undefined): boolean {
  return !!card && (card.state === State.Review || card.state === State.Relearning);
}
