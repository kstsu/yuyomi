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

/**
 * Why a stroke failed, in the order the check reports them (the first that applies wins):
 * the stroke went the wrong way, sits in another part of the character, is too short or too long,
 * has the wrong shape (or lost its bend), or starts or ends in the wrong place.
 */
export type StrokeIssue = 'reversed' | 'place' | 'short' | 'long' | 'bend' | 'shape' | 'start' | 'end';

/** perfect: inside every strict tolerance. good: inside every pass tolerance. wrong: outside one. */
export type StrokeGrade = 'perfect' | 'good' | 'wrong';

/** The raw measurements behind a check, all in the 109-unit stroke space unless noted. */
export interface StrokeMetrics {
  /** Size of the model stroke: the diagonal of its bounding box. Every distance tolerance grows with it. */
  size: number;
  /** Drawn length divided by model length. */
  lengthRatio: number;
  /** Distance between the drawn and the model start point, and end point. */
  start: number;
  end: number;
  /** Discrete Fréchet distance: the largest gap when walking both strokes in order. */
  frechet: number;
  /** Distance between the two strokes' centers. */
  place: number;
  /** Procrustes shape distance: RMS gap after removing position, size and rotation (0 = same shape, unitless). */
  shape: number;
  /** Mean difference in direction along the stroke after removing the overall rotation, in degrees. */
  bend: number;
  /** Overall rotation of the drawn stroke against the model, in degrees. */
  angle: number;
  /** Angle between the lines from start to end of both strokes, in degrees (0 for a closed model such as ㅇ).
   * Near 180 means the stroke went the other way, even for a dot. */
  heading: number;
}

export interface StrokeCheck {
  ok: boolean;
  grade: StrokeGrade;
  /** Why the stroke failed; null when it passed. */
  issue: StrokeIssue | null;
  /** True when the stroke has the right shape and place but was drawn from the wrong end. */
  reversed: boolean;
  metrics: StrokeMetrics;
}

/* ------------------------------------------------------------------------------------------------------------
 * Calibration (strokes.test.ts)
 *
 * The tolerances were tuned against every bundled stroke: all kana, 16 kanji from KanjiVG and all Hangul
 * diagrams, about 660 strokes. Each model stroke is redrawn honestly (jitter of ±3.5 units, an offset of 6,
 * the character scaled by 0.85 or 1.15 or rotated by 8°, a smooth wobble of ±3.5 with ends up to 8% short or
 * long), and wrongly (a short dab, half a stroke, reversed, mirrored, a corner cut, a straight line for a bent
 * stroke, moved far away, a random scribble, another stroke of the same character).
 *
 * Measured with these values: every honest jitter, offset, scale and rotation passes, and 1 stroke in about 660
 * fails under heavy wobble (a 20-unit hook). Every reversed, moved, scribbled or dabbed stroke fails, and so do
 * all mirrored, cut-corner and straight-line strokes with a clear corner. The other kanji (about 230, never used to
 * tune anything) check the same numbers with new seeds: describe('held-out kanji'). What still passes, by design
 * (each one has a test):
 * - a straight line for a gentle curve (the bottom of こ, さ, せ): graded "good", not "perfect";
 * - half of a dot, or one dakuten tick drawn for the other: dots are judged only on length, place and direction;
 * - one of two long parallel strokes 16 units apart in a squeezed vowel (ㅞ) drawn for the other.
 *
 * Distances are in the 109-unit KanjiVG box. A distance tolerance is `base + perSize × size`: the base covers
 * what no hand avoids whatever the stroke (pointer precision plus a beginner's natural drift, about 10 units or
 * 3 mm on a 300 px canvas), so dots such as those of ら, ふ or ㅎ are judged fairly; the per-size part grows with
 * the stroke, since a long freehand stroke drifts more. Angle tolerances do the opposite, `base + perInverse /
 * size`: the same shake over a shorter stroke turns its direction more.
 * ---------------------------------------------------------------------------------------------------------- */

/** Points per stroke after resampling. 32 keep corners sharp; the Fréchet table is 32×32 = 1024 cells. */
const N = 32;
/** Directions are measured over chords at least this long (units), so hand shake from point to point does not
 * look like a change of direction, while a real corner still does. Shake is a fixed size whatever the stroke,
 * so the chord is too, within MIN_CHORD and MAX_CHORD steps of the 32. */
const CHORD_UNITS = 8;
const MIN_CHORD = 3, MAX_CHORD = 8;
/** How far (in steps of the 32) the direction matching may slide one stroke against the other. */
const BAND = 3;
/** Smoothing passes over the resampled points (see smooth). */
const SMOOTH_PASSES = 2;

/** A distance tolerance: `base + perSize × size` units, size being the model stroke's bounding-box diagonal. */
interface Tolerance { base: number; perSize: number }
const tol = (t: Tolerance, size: number) => t.base + t.perSize * size;
/** An angle tolerance that shrinks as the stroke grows: `base + perInverse / size` degrees. */
interface Inverse { base: number; perInverse: number }
const inv = (t: Inverse, size: number) => t.base + t.perInverse / size;

interface Limits {
  ends: Tolerance;
  frechet: Tolerance;
  place: Tolerance;
  minLength: number;
  maxLength: number;
  shape: number;
  /** Degrees: `base + perInverse / size`. A short stroke's direction is noisier (the same shake over a shorter
   * chord), so it gets more room; a long stroke's bend is plain to see, so it gets less. */
  bend: Inverse;
  /** Degrees, same form as bend: a short, roundish stroke (the circle of ぱ) has no clear orientation. */
  angle: Inverse;
}

/**
 * Pass: the stroke is correct ("Good"). Why each value:
 * - ends 10 + 0.16 × size: honest offset, scale and rotation reach about 0.7 of it, wobble with sloppy ends 0.85.
 * - frechet 9 + 0.22 × size: only catches large detours; honest strokes reach about 0.7 of it. A dab or cut corner
 *   fails on length, bend or shape first.
 * - place 10 + 0.22 × size: the stroke is in the right part of the character.
 * - length 0.6 to 1.6 × the model: a dab on こ is 0.1 to 0.3, half a stroke 0.5; honest strokes stay in 0.75-1.3.
 * - shape 0.45: Procrustes distance; honest strokes reach about 0.35-0.4 (ends drawn short shift the point
 *   pairs), so this is a coarse check for a wholly different shape. The bend check does the fine work.
 * - bend 8 + 500 / size degrees: about 14° for く (size 82), where its straight line scores 26° and honest strokes
 *   at most 10°; about 25° for a 30-unit stroke, where honest jitter reaches 15-19°.
 * - angle 25 + 300 / size degrees: honest rotation is 8°, wobble on a small round stroke adds up to about 30°.
 */
const PASS: Limits = {
  ends: { base: 10, perSize: 0.16 },
  frechet: { base: 9, perSize: 0.22 },
  place: { base: 10, perSize: 0.22 },
  minLength: 0.6,
  maxLength: 1.6,
  shape: 0.45,
  bend: { base: 8, perInverse: 500 },
  angle: { base: 25, perInverse: 300 },
};

/**
 * Strict: the stroke is "Perfect". About half of each pass margin: a stroke 6 units off, or a long stroke rotated
 * by 8°, is good but not perfect; the model traced with ±3.5 units of jitter is still perfect for most strokes.
 */
const STRICT: Limits = {
  ends: { base: 4, perSize: 0.05 },
  frechet: { base: 5, perSize: 0.08 },
  place: { base: 4, perSize: 0.06 },
  minLength: 0.8,
  maxLength: 1.25,
  shape: 0.2,
  bend: { base: 5, perInverse: 200 },
  angle: { base: 10, perInverse: 100 },
};

/** Units of length slack on top of the ratios, so a 12-unit dot drawn as 22 units is not "too long". On the
 * short side only dots get slack: half a stroke must fail even for a 20-unit stroke of a small kana. */
const SHORT_SLACK = 2.5, LONG_SLACK = 4;
/** A stroke whose start-to-end line turns more than this from the model's (degrees) went the wrong way. Applies
 * to every stroke, dots included: an honest stroke stays within about 40°, a reversed one is near 180°. */
const MAX_HEADING = 100;
/** The start-to-end direction is only judged when the model's ends are at least this far apart (relative to
 * its length): a closed stroke such as ㅇ has no such direction. */
const OPEN_CHORD = 0.3;
/** Below this model size (units) a stroke is a dot or tick: its shape and direction are not judged, only its
 * length and place, since nobody can draw the shape of a 10-unit dot reliably. */
const DOT_SIZE = 18;
/** A model whose middle bulges at least this far from its start-end line (relative to its length) has a bend
 * worth naming; a drawn stroke bulging under half as much is "Missing the bend" rather than "Wrong shape". */
const BEND_BULGE = 0.12;

/* Scratch buffers: the check runs on every pointer-up, so it allocates no arrays per call. */
const ax = new Float64Array(N), ay = new Float64Array(N), bx = new Float64Array(N), by = new Float64Array(N);
const rowA = new Float64Array(N), rowB = new Float64Array(N), headA = new Float64Array(N), headB = new Float64Array(N);

/**
 * Compare a drawn stroke with the model stroke, both in the 109-unit space. Both are resampled to 32 evenly
 * spaced points, then judged on length, start and end, Fréchet distance, Procrustes shape, direction along
 * the stroke, rotation and position. Every distance tolerance scales with the model's size.
 */
export function checkStroke(model: readonly Pt[], drawn: readonly Pt[]): StrokeCheck {
  if (!resampleInto(model, ax, ay) || !resampleInto(drawn, bx, by)) return failUngradable();
  if (polyLength(ax, ay) === 0) return failUngradable();
  smooth(ax, ay); smooth(bx, by);
  const m = measure(false);
  if (!metricsFinite(m)) return failUngradable();
  const pass = judge(m, PASS);
  if (pass === null) return { ok: true, grade: judge(m, STRICT) === null ? 'perfect' : 'good', issue: null, reversed: false, metrics: m };
  // Wrong direction: the stroke points the other way or is out of place as drawn, but walked the other way
  // its start, end and path would be in place.
  const reversed = (m.heading > MAX_HEADING || !positionOk(m, PASS)) && positionOk(measure(true), PASS);
  return { ok: false, grade: 'wrong', issue: reversed ? 'reversed' : pass, reversed, metrics: m };
}

/** Every comparison with NaN is false, so a non-number measurement would slip past every limit as a pass. */
function metricsFinite(m: StrokeMetrics): boolean {
  return Number.isFinite(m.size + m.lengthRatio + m.start + m.end + m.frechet + m.place + m.shape + m.bend + m.angle + m.heading);
}

function failUngradable(): StrokeCheck {
  const inf = Number.POSITIVE_INFINITY;
  return {
    ok: false, grade: 'wrong', issue: 'short', reversed: false,
    metrics: { size: 0, lengthRatio: 0, start: inf, end: inf, frechet: inf, place: inf, shape: inf, bend: inf, angle: inf, heading: 0 },
  };
}

/** The start, end and walk of the stroke are in place: the checks a reversed stroke would pass. */
function positionOk(m: StrokeMetrics, l: Limits): boolean {
  const ends = tol(l.ends, m.size);
  return m.start <= ends && m.end <= ends && m.frechet <= tol(l.frechet, m.size);
}

/**
 * Apply one set of limits: null when inside all of them, else the issue to report. The order picks the most
 * helpful words when several limits fail at once.
 */
function judge(m: StrokeMetrics, l: Limits): StrokeIssue | null {
  const ends = tol(l.ends, m.size);
  const endsOff = m.start > ends || m.end > ends;
  // "In the wrong place" only when an end is off too: a stroke that starts and ends right but bulges elsewhere
  // (a straight line for つ) has the wrong shape, and saying so is more helpful.
  const placeOff = m.place > tol(l.place, m.size);
  if (placeOff && endsOff) return 'place';
  if (m.heading > MAX_HEADING) return 'shape';
  const shapeOff = m.size >= DOT_SIZE && (m.shape > l.shape || m.bend > inv(l.bend, m.size) || m.angle > inv(l.angle, m.size));
  const shapeIssue = shapeOff ? (missingBend() ? 'bend' : 'shape') : null;
  // With both ends in place, a wrong length comes from taking the wrong path: name the shape first.
  if (shapeIssue && !endsOff) return shapeIssue;
  const modelLen = polyLength(ax, ay), drawnLen = m.lengthRatio * modelLen;
  if (drawnLen < l.minLength * modelLen - (m.size < DOT_SIZE ? SHORT_SLACK : 0)) return 'short';
  if (drawnLen > l.maxLength * modelLen + LONG_SLACK) return 'long';
  if (shapeIssue) return shapeIssue;
  if (placeOff) return 'shape';
  if (m.start > ends) return 'start';
  if (m.end > ends) return 'end';
  if (m.frechet > tol(l.frechet, m.size)) return 'shape';
  return null;
}

/** The model bends clearly and the drawn stroke is much straighter. */
function missingBend(): boolean {
  const modelBulge = bulge(ax, ay);
  return modelBulge >= BEND_BULGE && bulge(bx, by) < modelBulge / 2;
}

/** All measurements between the resampled model (ax, ay) and drawn stroke (bx, by), optionally walking the
 * drawn stroke backwards. */
function measure(reverse: boolean): StrokeMetrics {
  const at = reverse ? (i: number) => N - 1 - i : (i: number) => i;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let cax = 0, cay = 0, cbx = 0, cby = 0;
  for (let i = 0; i < N; i++) {
    minX = Math.min(minX, ax[i]); maxX = Math.max(maxX, ax[i]);
    minY = Math.min(minY, ay[i]); maxY = Math.max(maxY, ay[i]);
    cax += ax[i]; cay += ay[i]; cbx += bx[i]; cby += by[i];
  }
  cax /= N; cay /= N; cbx /= N; cby /= N;
  const s = at(0), e = at(N - 1);
  const modelLen = polyLength(ax, ay);
  const mdx = ax[N - 1] - ax[0], mdy = ay[N - 1] - ay[0], ddx = bx[e] - bx[s], ddy = by[e] - by[s];
  const open = Math.hypot(mdx, mdy) >= OPEN_CHORD * modelLen && Math.hypot(ddx, ddy) > 0;
  const { shape, angle } = procrustes(cax, cay, cbx, cby, at);
  return {
    size: Math.hypot(maxX - minX, maxY - minY),
    lengthRatio: modelLen > 0 ? polyLength(bx, by) / modelLen : 0,
    start: Math.hypot(bx[s] - ax[0], by[s] - ay[0]),
    end: Math.hypot(bx[e] - ax[N - 1], by[e] - ay[N - 1]),
    frechet: frechet(at),
    place: Math.hypot(cbx - cax, cby - cay),
    shape,
    angle,
    bend: bendDegrees(at),
    heading: open ? Math.abs(Math.atan2(mdx * ddy - mdy * ddx, mdx * ddx + mdy * ddy)) * (180 / Math.PI) : 0,
  };
}

/**
 * Procrustes comparison: center both strokes, scale each to unit RMS radius (the same as a unit sum of squares
 * up to a factor of N), rotate the drawn one onto the model (the best-fit 2D rotation has a closed form), and
 * return the RMS gap per point that is left plus the rotation. Nothing is scaled explicitly: the value comes from
 * the correlation of the two centered strokes.
 */
function procrustes(cax: number, cay: number, cbx: number, cby: number, at: (i: number) => number): { shape: number; angle: number } {
  let ra = 0, rb = 0, dot = 0, cross = 0;
  for (let i = 0; i < N; i++) {
    const j = at(i);
    const px = ax[i] - cax, py = ay[i] - cay, qx = bx[j] - cbx, qy = by[j] - cby;
    ra += px * px + py * py; rb += qx * qx + qy * qy;
    dot += px * qx + py * qy; cross += qx * py - qy * px;
  }
  if (ra === 0 || rb === 0) return { shape: ra === rb ? 0 : 2, angle: 0 };
  // With both strokes at unit RMS radius, the mean squared gap left after the best rotation is 2 - 2·|correlation|,
  // so its square root is the RMS gap. (At unit sum of squares, the same number is the plain distance between them.)
  const corr = Math.hypot(dot, cross) / Math.sqrt(ra * rb);
  return { shape: Math.sqrt(Math.max(0, 2 - 2 * corr)), angle: Math.abs(Math.atan2(cross, dot)) * (180 / Math.PI) };
}

/**
 * Mean direction difference along the stroke, after removing the overall rotation, in degrees. A straight line
 * drawn for a bent stroke differs from each leg by about half the bend angle along its whole length; a hook
 * drawn the wrong way differs by much more where the hook is.
 *
 * The two direction sequences are matched with dynamic time warping in a narrow band (±BAND steps), not point
 * by point: a hand that starts a little late or speeds up through a curve shifts where along the stroke each
 * direction comes, and that should not count as a wrong shape. The band keeps a missing corner from being
 * "warped away".
 */
function bendDegrees(at: (i: number) => number): number {
  const step = polyLength(ax, ay) / (N - 1);
  const chord = Math.min(MAX_CHORD, Math.max(MIN_CHORD, Math.round(CHORD_UNITS / (step || 1))));
  const count = N - chord;
  let sin = 0, cos = 0;
  for (let i = 0; i < count; i++) {
    const j0 = at(i), j1 = at(i + chord);
    headA[i] = Math.atan2(ay[i + chord] - ay[i], ax[i + chord] - ax[i]);
    headB[i] = Math.atan2(by[j1] - by[j0], bx[j1] - bx[j0]);
    const d = wrap(headB[i] - headA[i]);
    sin += Math.sin(d); cos += Math.cos(d);
  }
  const offset = Math.atan2(sin, cos);
  // Symmetric DTW: a diagonal step costs 2·c, a sideways step c, normalized by the sequences' total length.
  let prev = rowA, cur = rowB;
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < count; j++) {
      if (Math.abs(i - j) > BAND) { cur[j] = Infinity; continue; }
      const c = Math.abs(wrap(headB[j] - headA[i] - offset));
      if (i === 0 && j === 0) cur[j] = 2 * c;
      else if (i === 0) cur[j] = cur[j - 1] + c;
      else if (j === 0) cur[j] = prev[0] + c;
      else cur[j] = Math.min(prev[j - 1] + 2 * c, prev[j] + c, cur[j - 1] + c);
    }
    const t = prev; prev = cur; cur = t;
  }
  return (prev[count - 1] / (2 * count)) * (180 / Math.PI);
}

/** Discrete Fréchet distance between the model and the drawn stroke, with two rolling rows of the table. */
function frechet(at: (i: number) => number): number {
  let prev = rowA, cur = rowB;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const k = at(j);
      const d = Math.hypot(ax[i] - bx[k], ay[i] - by[k]);
      let best: number;
      if (i === 0 && j === 0) best = 0;
      else if (i === 0) best = cur[j - 1];
      else if (j === 0) best = prev[0];
      else best = Math.min(prev[j], prev[j - 1], cur[j - 1]);
      cur[j] = Math.max(best, d);
    }
    const t = prev; prev = cur; cur = t;
  }
  return prev[N - 1];
}

/** How far the stroke's middle strays from the line through its ends, relative to its length. */
function bulge(xs: Float64Array, ys: Float64Array): number {
  const len = polyLength(xs, ys);
  if (len === 0) return 0;
  const dx = xs[N - 1] - xs[0], dy = ys[N - 1] - ys[0];
  const chord = Math.hypot(dx, dy);
  let far = 0;
  for (let i = 1; i < N - 1; i++) {
    const px = xs[i] - xs[0], py = ys[i] - ys[0];
    // A closed stroke (ㅇ) has no chord: use the distance from the start instead.
    far = Math.max(far, chord > 1e-6 ? Math.abs(px * dy - py * dx) / chord : Math.hypot(px, py));
  }
  return far / len;
}

function polyLength(xs: Float64Array, ys: Float64Array): number {
  let len = 0;
  for (let i = 1; i < N; i++) len += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  return len;
}

/**
 * Two passes of a [1 2 1] / 4 filter over the inner points (the ends stay put). It removes point-to-point
 * shake of the hand (and of the mouse) but keeps corners: at 32 points a corner is only rounded over about
 * 2 points either side. Applied to the model too, so both are judged the same way.
 */
function smooth(xs: Float64Array, ys: Float64Array): void {
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    let px = xs[0], py = ys[0];
    for (let i = 1; i < N - 1; i++) {
      const x = xs[i], y = ys[i];
      xs[i] = (px + 2 * x + xs[i + 1]) / 4; ys[i] = (py + 2 * y + ys[i + 1]) / 4;
      px = x; py = y;
    }
  }
}

/** Angle into (-π, π]. */
function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

/** Resample a polyline into N evenly spaced points (by arc length), written into xs/ys. False when empty. */
function resampleInto(pts: readonly Pt[], xs: Float64Array, ys: Float64Array): boolean {
  if (pts.length === 0) return false;
  for (const p of pts) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (pts.length === 1 || total === 0) { xs.fill(pts[0].x); ys.fill(pts[0].y); return true; }
  let seg = 1, before = 0;
  let segLen = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  for (let k = 0; k < N; k++) {
    const t = (k / (N - 1)) * total;
    while (seg < pts.length - 1 && before + segLen < t) {
      before += segLen; seg++;
      segLen = Math.hypot(pts[seg].x - pts[seg - 1].x, pts[seg].y - pts[seg - 1].y);
    }
    const f = segLen > 0 ? Math.min(1, Math.max(0, (t - before) / segLen)) : 0;
    xs[k] = pts[seg - 1].x + f * (pts[seg].x - pts[seg - 1].x);
    ys[k] = pts[seg - 1].y + f * (pts[seg].y - pts[seg - 1].y);
  }
  return true;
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
