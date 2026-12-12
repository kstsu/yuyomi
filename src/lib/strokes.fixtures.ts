/**
 * Test helpers for the stroke checker: model strokes from real path data (without a browser) and seeded
 * ways to redraw them, honestly or wrongly. Used only by tests.
 */
import { resample, type Pt } from './strokes';

/** Center of the 109-unit KanjiVG box. */
const CENTER = 54.5;

/** Small seeded random generator (mulberry32), so every test run draws the same strokes. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [-amp, amp]. */
const spread = (rnd: () => number, amp: number) => (rnd() * 2 - 1) * amp;

/**
 * Flatten an SVG path (the M, L, H, V, C, S and Z commands used by KanjiVG and the Hangul diagrams, absolute or
 * relative) into a dense polyline.
 */
export function flattenPath(d: string): Pt[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const out: Pt[] = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx2 = 0, cy2 = 0, lastCubic = false;
  const num = () => Number(tokens[i++]);
  const cubic = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => {
    for (let k = 1; k <= 24; k++) {
      const t = k / 24, u = 1 - t;
      out.push({
        x: u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
        y: u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
      });
    }
    cx2 = x2; cy2 = y2; x = x3; y = y3; lastCubic = true;
  };
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': x = ox + num(); y = oy + num(); sx = x; sy = y; out.push({ x, y }); cmd = rel ? 'l' : 'L'; lastCubic = false; break;
      case 'L': x = ox + num(); y = oy + num(); out.push({ x, y }); lastCubic = false; break;
      case 'H': x = (rel ? x : 0) + num(); out.push({ x, y }); lastCubic = false; break;
      case 'V': y = (rel ? y : 0) + num(); out.push({ x, y }); lastCubic = false; break;
      case 'C': { const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(); cubic(x1, y1, x2, y2, ox + num(), oy + num()); break; }
      case 'S': {
        const x1 = lastCubic ? 2 * x - cx2 : x, y1 = lastCubic ? 2 * y - cy2 : y;
        const x2 = ox + num(), y2 = oy + num();
        cubic(x1, y1, x2, y2, ox + num(), oy + num());
        break;
      }
      case 'Z': x = sx; y = sy; out.push({ x, y }); lastCubic = false; break;
      default: throw new Error(`Unsupported path command ${cmd} in ${d}`);
    }
  }
  return out;
}

/** A model stroke as the app builds it: 32 points evenly spaced along the path (like samplePath). */
export const modelStroke = (d: string): Pt[] => resample(flattenPath(d), 32);

export function pathLength(pts: readonly Pt[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
}

/** The stroke as pointer events would deliver it: a point about every `spacing` units. */
export function asInput(pts: Pt[], spacing = 3): Pt[] {
  return resample(pts, Math.max(2, Math.round(pathLength(pts) / spacing) + 1));
}

/** Independent jitter of up to ±amp units on input points about 5 units apart (a fast, shaky stroke). */
export const jitter = (pts: Pt[], rnd: () => number, amp: number): Pt[] =>
  asInput(pts, 5).map((p) => ({ x: p.x + spread(rnd, amp), y: p.y + spread(rnd, amp) }));

/** Move a stroke by (dx, dy). */
export const shift = (pts: Pt[], dx: number, dy: number): Pt[] => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));

/** Scale a stroke about the center of the character box (the whole character drawn bigger or smaller). */
export const scale = (pts: Pt[], f: number): Pt[] =>
  pts.map((p) => ({ x: CENTER + (p.x - CENTER) * f, y: CENTER + (p.y - CENTER) * f }));

/** Rotate a stroke about the center of the character box, in degrees. */
export function rotate(pts: Pt[], deg: number): Pt[] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map((p) => ({ x: CENTER + (p.x - CENTER) * c - (p.y - CENTER) * s, y: CENTER + (p.x - CENTER) * s + (p.y - CENTER) * c }));
}

/**
 * A hand-drawn-looking version: smooth noise along the stroke (two slow waves per axis, up to ±amp units),
 * as a real hand wobbles, plus ends that stop a little short or run a little long.
 */
export function wobble(pts: Pt[], rnd: () => number, amp: number): Pt[] {
  const dense = asInput(pts, 1.5);
  const len = pathLength(dense);
  // A hand wobbles over a few centimeters whatever the stroke: waves 25 to 60 units long.
  const waves = Array.from({ length: 4 }, () => ({ cycles: len / (25 + rnd() * 35), phase: rnd() * Math.PI * 2 }));
  let along = 0;
  const wavy = dense.map((p, i) => {
    if (i > 0) along += Math.hypot(p.x - dense[i - 1].x, p.y - dense[i - 1].y);
    const t = len > 0 ? along / len : 0;
    const w = (k: number) => Math.sin(2 * Math.PI * waves[k].cycles * t + waves[k].phase);
    return { x: p.x + (amp / 2) * (w(0) + w(1)), y: p.y + (amp / 2) * (w(2) + w(3)) };
  });
  return sloppyEnds(wavy, rnd, 0.08);
}

/** Trim or extend each end along the stroke by up to `frac` of its length. */
export function sloppyEnds(pts: Pt[], rnd: () => number, frac: number): Pt[] {
  const len = pathLength(pts);
  const out = pts.slice();
  const extend = (from: Pt, toward: Pt, by: number): Pt => {
    const d = Math.hypot(toward.x - from.x, toward.y - from.y) || 1;
    return { x: from.x + ((from.x - toward.x) / d) * by, y: from.y + ((from.y - toward.y) / d) * by };
  };
  const startBy = spread(rnd, frac) * len, endBy = spread(rnd, frac) * len;
  const trimmed = trim(out, Math.max(0, -startBy), Math.max(0, -endBy));
  if (startBy > 0) trimmed.unshift(extend(trimmed[0], trimmed[Math.min(3, trimmed.length - 1)], startBy));
  if (endBy > 0) trimmed.push(extend(trimmed[trimmed.length - 1], trimmed[Math.max(0, trimmed.length - 4)], endBy));
  return trimmed;
}

/** Drop `head` units of length from the start and `tail` units from the end. */
function trim(pts: Pt[], head: number, tail: number): Pt[] {
  const dense = asInput(pts, 0.5);
  const step = pathLength(dense) / (dense.length - 1);
  return dense.slice(Math.round(head / step), dense.length - Math.round(tail / step));
}

/** Only the first `frac` of the stroke. */
export const truncate = (pts: Pt[], frac: number): Pt[] => trim(pts, 0, (1 - frac) * pathLength(pts));

/** The stroke drawn from the other end. */
export const reverse = (pts: Pt[]): Pt[] => pts.slice().reverse();

/** Mirror left to right about the stroke's own center. */
export function mirror(pts: Pt[]): Pt[] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  return pts.map((p) => ({ x: 2 * cx - p.x, y: p.y }));
}

/** Cut the stroke's sharpest corner: skip the part within ±`frac` of its length around the point farthest
 * from the line through its ends, joining the two sides with a straight line. */
export function cutCorner(pts: Pt[], frac = 0.25): Pt[] {
  const dense = asInput(pts, 0.5);
  const a = dense[0], b = dense[dense.length - 1];
  const dx = b.x - a.x, dy = b.y - a.y, chord = Math.hypot(dx, dy) || 1;
  let far = 0, at = 0;
  dense.forEach((p, i) => {
    const d = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / chord;
    if (d > far) { far = d; at = i; }
  });
  const span = Math.round(frac * dense.length);
  return [...dense.slice(0, Math.max(1, at - span)), ...dense.slice(Math.min(dense.length - 1, at + span))];
}

/** A short dab of `len` units through the middle of the stroke, along its direction there. */
export function dab(pts: Pt[], len: number): Pt[] {
  const dense = asInput(pts, 0.5);
  const mid = Math.floor(dense.length / 2);
  const p = dense[mid], q = dense[Math.min(dense.length - 1, mid + 4)];
  const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  const ux = (q.x - p.x) / d, uy = (q.y - p.y) / d;
  return asInput([{ x: p.x - (ux * len) / 2, y: p.y - (uy * len) / 2 }, { x: p.x + (ux * len) / 2, y: p.y + (uy * len) / 2 }], 1);
}

/** A random scribble inside the box. */
export function scribble(rnd: () => number): Pt[] {
  const out: Pt[] = [{ x: 20 + rnd() * 70, y: 20 + rnd() * 70 }];
  for (let i = 0; i < 12; i++) {
    const last = out[out.length - 1];
    out.push({ x: Math.min(105, Math.max(4, last.x + spread(rnd, 30))), y: Math.min(105, Math.max(4, last.y + spread(rnd, 30))) });
  }
  return asInput(out, 2);
}

/** A straight line between two points, as input points. */
export const straight = (a: Pt, b: Pt): Pt[] => asInput([a, b], 2);
