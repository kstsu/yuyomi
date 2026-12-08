import { describe, expect, it } from 'vitest';
import { backingSize, movePoints, segmentStart, toStrokePoint } from './drawing';

describe('backingSize', () => {
  it('is the plain size at ratio 1 or unusable ratios', () => {
    expect(backingSize(300, 1)).toBe(300);
    expect(backingSize(300, 0.5)).toBe(300);
    expect(backingSize(300, NaN)).toBe(300);
  });
  it('scales with the pixel ratio, capped at 2', () => {
    expect(backingSize(300, 1.25)).toBe(375);
    expect(backingSize(300, 2)).toBe(600);
    expect(backingSize(300, 3)).toBe(600);
  });
});

describe('toStrokePoint', () => {
  const rect = { left: 10, top: 20, width: 218, height: 218 };
  it('maps the corners and centre to the 109 space', () => {
    expect(toStrokePoint(rect, 10, 20)).toEqual({ x: 0, y: 0 });
    expect(toStrokePoint(rect, 228, 238)).toEqual({ x: 109, y: 109 });
    expect(toStrokePoint(rect, 119, 129)).toEqual({ x: 54.5, y: 54.5 });
  });
});

describe('movePoints', () => {
  it('uses the coalesced samples when there are some', () => {
    const a = { clientX: 1, clientY: 1 }, b = { clientX: 2, clientY: 2 };
    expect(movePoints({ clientX: 3, clientY: 3, getCoalescedEvents: () => [a, b] })).toEqual([a, b]);
  });
  it('falls back to the event itself', () => {
    const e = { clientX: 3, clientY: 4 };
    expect(movePoints(e)).toEqual([e]);
    expect(movePoints({ ...e, getCoalescedEvents: () => [] })).toHaveLength(1);
  });
});

describe('segmentStart', () => {
  it('overlaps one point so the new segment joins the old one', () => {
    expect(segmentStart(0)).toBe(0);
    expect(segmentStart(1)).toBe(0);
    expect(segmentStart(5)).toBe(4);
  });
});
