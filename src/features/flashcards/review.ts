import { Rating, type Grade } from '../../lib/srs';

/**
 * One run through a snapshot of the study queue (Flashcards page and Study now). The queue is taken when the run
 * starts so ratings don't reshuffle it; cards rated Again come back at the end. Saving the rating is the caller's
 * job (lib/rating.ts applyRating); this only tracks where the run is and how it went.
 */
export interface ReviewRun {
  queue: string[];
  idx: number;
  /** Cards that had never been studied when the run started. */
  newIds: string[];
  /** The answer side is showing. */
  shown: boolean;
  /** Ratings given, and how many of them were not Again. */
  rated: number;
  remembered: number;
  /** Distinct cards rated at least once. */
  seen: string[];
}

export type ReviewAction = { type: 'reveal' } | { type: 'rated'; id: string; grade: Grade };

export function startRun(due: readonly string[], newCards: readonly string[]): ReviewRun {
  return { queue: [...due, ...newCards], idx: 0, newIds: [...newCards], shown: false, rated: 0, remembered: 0, seen: [] };
}

export function reviewReducer(run: ReviewRun, action: ReviewAction): ReviewRun {
  switch (action.type) {
    case 'reveal':
      return run.shown ? run : { ...run, shown: true };
    case 'rated': {
      // A stale rating (double press, a key repeat that slipped through) must not skip the next card.
      if (run.queue[run.idx] !== action.id) return run;
      const again = action.grade === Rating.Again;
      return {
        ...run,
        queue: again ? [...run.queue, action.id] : run.queue,
        idx: run.idx + 1,
        shown: false,
        rated: run.rated + 1,
        remembered: run.remembered + (again ? 0 : 1),
        seen: run.seen.includes(action.id) ? run.seen : [...run.seen, action.id],
      };
    }
  }
}

export const currentCard = (run: ReviewRun): string | undefined => run.queue[run.idx];
export const cardsLeft = (run: ReviewRun): number => Math.max(0, run.queue.length - run.idx);
/** New cards rated at least once in this run. */
export const newCardsSeen = (run: ReviewRun): number => run.seen.filter((id) => run.newIds.includes(id)).length;
