/** Stroke paths in a 109×109 viewBox (KanjiVG convention), keyed by character. */
export type StrokeData = Record<string, string[]>;

export interface Pt { x: number; y: number }

/** Resample a polyline to n evenly spaced points. */
export function resample(pts: Pt[], n: number): Pt[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array(n).fill(pts[0]);
  const d: number[] = [0];
  for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = d[d.length - 1] || 1;
  const out: Pt[] = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const t = (k / (n - 1)) * total;
    while (j < d.length - 1 && d[j] < t) j++;
    const seg = d[j] - d[j - 1] || 1;
    const f = Math.min(1, Math.max(0, (t - d[j - 1]) / seg));
    out.push({ x: pts[j - 1].x + f * (pts[j].x - pts[j - 1].x), y: pts[j - 1].y + f * (pts[j].y - pts[j - 1].y) });
  }
  return out;
}

export interface StrokeCheck { ok: boolean; meanDist: number; reversed: boolean }

/**
 * Compare a drawn stroke with the reference stroke (both in 109-unit space).
 * Passes when the average point distance is small and direction matches.
 */
export function checkStroke(ref: Pt[], drawn: Pt[], tolerance = 16): StrokeCheck {
  const n = 16;
  const a = resample(ref, n), b = resample(drawn, n);
  if (!a.length || !b.length) return { ok: false, meanDist: Infinity, reversed: false };
  const mean = (p: Pt[], q: Pt[]) => p.reduce((s, pt, i) => s + Math.hypot(pt.x - q[i].x, pt.y - q[i].y), 0) / n;
  const fwd = mean(a, b);
  const rev = mean(a, [...b].reverse());
  const reversed = rev + 4 < fwd;
  return { ok: !reversed && fwd <= tolerance, meanDist: fwd, reversed };
}

/** Sample points along an SVG path string (browser only). */
export function samplePath(d: string, n = 32): Pt[] {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  const len = p.getTotalLength();
  return Array.from({ length: n }, (_, i) => {
    const pt = p.getPointAtLength((i / (n - 1)) * len);
    return { x: pt.x, y: pt.y };
  });
}
