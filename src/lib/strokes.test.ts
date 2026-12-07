import { describe, it, expect } from 'vitest';
import { checkStroke, resample } from './strokes';

const line = (x1: number, y1: number, x2: number, y2: number) =>
  Array.from({ length: 10 }, (_, i) => ({ x: x1 + ((x2 - x1) * i) / 9, y: y1 + ((y2 - y1) * i) / 9 }));

describe('stroke checking', () => {
  it('resamples to n points', () => {
    expect(resample(line(0, 0, 10, 0), 5).map((p) => Math.round(p.x))).toEqual([0, 3, 5, 8, 10]);
  });
  it('accepts a close stroke', () => {
    expect(checkStroke(line(20, 50, 90, 50), line(22, 54, 88, 47)).ok).toBe(true);
  });
  it('rejects a reversed stroke', () => {
    const r = checkStroke(line(20, 50, 90, 50), line(90, 50, 20, 50));
    expect(r.ok).toBe(false);
    expect(r.reversed).toBe(true);
  });
  it('rejects a stroke in the wrong place', () => {
    expect(checkStroke(line(20, 20, 90, 20), line(20, 90, 90, 90)).ok).toBe(false);
  });
});
