import type { Pt } from './strokes';

/** Side of the stroke space the canvas maps to (the KanjiVG 109-unit box). */
export const STROKE_SPACE = 109;

/** Largest backing-store scale: more only costs software rendering time, a pen stroke does not need it. */
const MAX_BACKING_SCALE = 2;

/** Pixels of backing store for a canvas drawn `size` CSS pixels wide, for a given devicePixelRatio. */
export function backingSize(size: number, dpr: number): number {
  const ratio = Number.isFinite(dpr) && dpr > 1 ? Math.min(dpr, MAX_BACKING_SCALE) : 1;
  return Math.round(size * ratio);
}

/** A pointer position as a point in the 109-unit stroke space, given the canvas's box on screen. */
export function toStrokePoint(rect: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number): Pt {
  return { x: ((clientX - rect.left) / rect.width) * STROKE_SPACE, y: ((clientY - rect.top) / rect.height) * STROKE_SPACE };
}

export interface PointLike { clientX: number; clientY: number }

/**
 * The points a pointermove should add: all the coalesced samples when the browser provides them (a fast
 * stroke produces several per frame), else just the event itself.
 */
export function movePoints(e: PointLike & { getCoalescedEvents?: () => PointLike[] }): PointLike[] {
  const co = e.getCoalescedEvents?.();
  return co && co.length ? co : [e];
}

/** Index to start drawing the live stroke's new segment from: one point back so it joins the part already drawn. */
export function segmentStart(drawnCount: number): number {
  return Math.max(0, drawnCount - 1);
}
