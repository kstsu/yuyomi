import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import type { StoredCard } from './types';

export { Rating };
export type { Grade };

const scheduler = fsrs(generatorParameters({ enable_fuzz: false, request_retention: 0.9 }));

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

export function fromStored(s: StoredCard): Card {
  return {
    ...s,
    due: new Date(s.due),
    last_review: s.last_review ? new Date(s.last_review) : undefined,
  } as Card;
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
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo}mo`;
  return `${(d / 365).toFixed(1)}y`;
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

/** A card counts as "learned" once it has graduated past the learning state at least once. */
export function isLearned(card: StoredCard | undefined): boolean {
  return !!card && card.state === 2 /* Review */ ;
}
