import { describe, it, expect } from 'vitest';
import { checkStroke, resample, type Pt, type StrokeCheck } from './strokes';
import * as F from './strokes.fixtures';
import { JA_STROKES } from '../languages/ja/strokes';
import { KO_STROKES } from '../languages/ko/strokes';

const DATA: Record<string, string[]> = { ...JA_STROKES, ...KO_STROKES };
const model = (char: string): Pt[][] => {
  const paths = DATA[char];
  if (!paths) throw new Error(`No stroke data for ${char}`);
  return paths.map(F.modelStroke);
};
/** Stroke n (from 1) of a character. */
const strokeOf = (char: string, n: number): Pt[] => {
  const s = model(char)[n - 1];
  if (!s) throw new Error(`${char} has no stroke ${n}`);
  return s;
};
const allStrokes = (chars: readonly string[]) => chars.flatMap((c) => model(c).map((_, i) => [c, i + 1] as const));
type Redraw = (m: Pt[], rnd: () => number) => Pt[];

/** Kana, kanji and Hangul letters the named cases below are drawn from. */
const FIXTURES = ['こ', 'く', 'ら', 'ふ', 'し', 'つ', 'ん', 'あ', 'た', 'い', 'り', '日', '人', '水', '口', '九', '十', 'ㄱ', 'ㄴ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅇ', 'ㅊ', 'ㅎ', 'ㅏ', 'ㅜ', 'ㅍ'];

/** Every fixture stroke that fails when redrawn, as "char+stroke: issue". Empty when all pass. */
function failures(redraw: Redraw, seed = 1): string[] {
  const rnd = F.seeded(seed);
  return allStrokes(FIXTURES).flatMap(([c, n]) => {
    const r = checkStroke(strokeOf(c, n), redraw(strokeOf(c, n), rnd));
    return r.ok ? [] : [`${c}${n}: ${r.issue}`];
  });
}

/** Every listed stroke that wrongly passes when redrawn. */
function passes(cases: readonly (readonly [string, number])[], redraw: Redraw, seed = 7): string[] {
  const rnd = F.seeded(seed);
  return cases.flatMap(([c, n]) => (checkStroke(strokeOf(c, n), redraw(strokeOf(c, n), rnd)).ok ? [`${c}${n}`] : []));
}

/** The issue each listed stroke gets when redrawn, keeping only those that differ from `want`. */
function otherIssues(cases: readonly (readonly [string, number])[], redraw: Redraw, want: StrokeCheck['issue']): string[] {
  const rnd = F.seeded(5);
  return cases.flatMap(([c, n]) => {
    const issue = checkStroke(strokeOf(c, n), redraw(strokeOf(c, n), rnd)).issue;
    return issue === want ? [] : [`${c}${n}: ${issue}`];
  });
}

describe('resample', () => {
  it('spaces points evenly along the line', () => {
    const line = Array.from({ length: 10 }, (_, i) => ({ x: (10 * i) / 9, y: 0 }));
    expect(resample(line, 5).map((p) => Math.round(p.x))).toEqual([0, 3, 5, 8, 10]);
  });
});

describe('invalid input is never graded as correct', () => {
  const ku = strokeOf('く', 1);
  const bad = (v: number): Pt[] => ku.map((p, i) => (i === 3 ? { x: v, y: p.y } : p));

  it.each([['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity]])('fails a drawn stroke with a %s coordinate', (_, v) => {
    expect(checkStroke(ku, bad(v))).toMatchObject({ ok: false, grade: 'wrong' });
    expect(checkStroke(ku, ku.map((p) => ({ x: p.x, y: v })))).toMatchObject({ ok: false, grade: 'wrong' });
  });

  it('fails when the model has a non-number coordinate', () => {
    expect(checkStroke(bad(NaN), ku)).toMatchObject({ ok: false, grade: 'wrong' });
  });

  it('fails a one-point or zero-length model, even when the drawn stroke is the same', () => {
    const dot = { x: 50, y: 50 };
    expect(checkStroke([dot], [dot])).toMatchObject({ ok: false, grade: 'wrong' });
    expect(checkStroke([dot, dot, dot], [dot, dot, dot])).toMatchObject({ ok: false, grade: 'wrong' });
    expect(checkStroke([dot, dot], ku)).toMatchObject({ ok: false, grade: 'wrong' });
  });

  it('fails coordinates so large that a measurement overflows', () => {
    expect(checkStroke(ku, ku.map((p) => ({ x: p.x * 1e308, y: p.y * 1e308 }))).ok).toBe(false);
  });
});

describe('checkStroke basics', () => {
  it('grades the model stroke itself as perfect', () => {
    expect(checkStroke(strokeOf('く', 1), strokeOf('く', 1))).toMatchObject({ ok: true, grade: 'perfect', issue: null, reversed: false });
  });

  it('fails an empty stroke as too short', () => {
    expect(checkStroke(strokeOf('く', 1), [])).toMatchObject({ ok: false, grade: 'wrong', issue: 'short' });
  });

  it('fails a single tap as too short', () => {
    expect(checkStroke(strokeOf('く', 1), [{ x: 40, y: 50 }, { x: 40, y: 50 }]).issue).toBe('short');
  });

  it('grades a correct stroke 6 units off as good, not perfect', () => {
    expect(checkStroke(strokeOf('十', 1), F.shift(strokeOf('十', 1), 6, 6))).toMatchObject({ ok: true, grade: 'good' });
  });

  it('does not depend on how densely the pointer was sampled', () => {
    expect(checkStroke(strokeOf('つ', 1), F.asInput(strokeOf('つ', 1), 0.3)).grade).toBe('perfect');
  });
});

describe('the cases from issue #58', () => {
  it.each([1, 2])('fails a short dab on the middle of こ stroke %i as too short', (n) => {
    expect(checkStroke(strokeOf('こ', n), F.dab(strokeOf('こ', n), 8))).toMatchObject({ ok: false, issue: 'short' });
  });

  it('fails a straight line from the start to the end of く as missing the bend', () => {
    const ku = strokeOf('く', 1);
    expect(checkStroke(ku, F.straight(ku[0], ku[ku.length - 1]))).toMatchObject({ ok: false, issue: 'bend' });
  });

  it('fails a straight vertical line down the middle of く as missing the bend', () => {
    expect(checkStroke(strokeOf('く', 1), F.straight({ x: 50, y: 15 }, { x: 50, y: 94 }))).toMatchObject({ ok: false, issue: 'bend' });
  });
});

describe('honest strokes pass (fixtures: kana, kanji and Hangul)', () => {
  it('the model itself, drawn as pointer input, as perfect', () => {
    const notPerfect = allStrokes(FIXTURES).filter(([c, n]) => checkStroke(strokeOf(c, n), F.asInput(strokeOf(c, n), 2.5)).grade !== 'perfect');
    expect(notPerfect).toEqual([]);
  });

  it.each([1, 2, 3])('random jitter of ±3.5 units (seed %i)', (seed) => {
    expect(failures((m, rnd) => F.jitter(m, rnd, 3.5), seed)).toEqual([]);
  });

  it.each([[6, 0], [-6, 0], [0, 6], [0, -6], [6, 6], [-6, -6], [6, -6], [-6, 6]])('an offset of (%i, %i)', (dx, dy) => {
    expect(failures((m) => F.shift(m, dx, dy))).toEqual([]);
  });

  it.each([0.85, 0.9, 1.1, 1.15])('the character drawn at scale %f', (f) => {
    expect(failures((m) => F.scale(m, f))).toEqual([]);
  });

  it.each([-8, -4, 4, 8])('the character rotated by %i degrees', (deg) => {
    expect(failures((m) => F.rotate(m, deg))).toEqual([]);
  });

  it.each([1, 2, 3])('a wobbly hand-drawn version with sloppy ends (seed %i)', (seed) => {
    expect(failures((m, rnd) => F.wobble(m, rnd, 3.5), seed)).toEqual([]);
  });
});

describe('wrong strokes fail (fixtures)', () => {
  /** Strokes long enough that half of one is a real mistake, not a smaller dot. */
  const LONG = allStrokes(FIXTURES).filter(([c, n]) => F.pathLength(strokeOf(c, n)) >= 30);
  /** Strokes with a clear corner or bend. */
  const CORNERED = [['く', 1], ['し', 1], ['つ', 1], ['ん', 1], ['口', 2], ['日', 2], ['九', 2], ['ㄱ', 1], ['ㄷ', 2], ['ㅋ', 1], ['ㄴ', 1], ['ㄹ', 1], ['ㄹ', 3], ['ㅁ', 2]] as const;
  /** Strokes that are not their own mirror image. */
  const ASYMMETRIC = [['く', 1], ['し', 1], ['つ', 1], ['ら', 2], ['ん', 1], ['あ', 3], ['い', 1], ['り', 2], ['人', 1], ['人', 2], ['水', 1], ['九', 1], ['口', 2], ['ㄱ', 1], ['ㄴ', 1], ['ㅁ', 2]] as const;

  it('truncated to half its length', () => {
    expect(passes(LONG, (m) => F.truncate(m, 0.5))).toEqual([]);
  });

  // A hooked stroke cut in half (こ 1) may end near the model's end and be called "Missing the bend" instead.
  it('truncated to half its length, on strokes without a hook: too short', () => {
    expect(otherIssues([['十', 1], ['十', 2], ['人', 1], ['し', 1], ['つ', 1], ['ㅡ', 1], ['ㄱ', 1], ['ㅇ', 1]], (m) => F.truncate(m, 0.5), 'short')).toEqual([]);
  });

  it('drawn backwards, dots included: wrong direction', () => {
    expect(otherIssues(allStrokes(FIXTURES), F.reverse, 'reversed')).toEqual([]);
  });

  it('the circle of ㅇ drawn clockwise: wrong direction', () => {
    expect(checkStroke(strokeOf('ㅇ', 1), F.reverse(strokeOf('ㅇ', 1)))).toMatchObject({ ok: false, issue: 'reversed', reversed: true });
  });

  it('mirrored left to right', () => {
    expect(passes(ASYMMETRIC, F.mirror)).toEqual([]);
  });

  it('with its corner cut off', () => {
    expect(passes(CORNERED, (m) => F.cutCorner(m, 0.4))).toEqual([]);
  });

  it('a straight line instead of a cornered stroke: missing the bend', () => {
    expect(otherIssues(CORNERED, (m) => F.straight(m[0], m[m.length - 1]), 'bend')).toEqual([]);
  });

  it('moved far away: in the wrong place', () => {
    expect(otherIssues(allStrokes(FIXTURES), (m) => F.shift(m, 35, 20), 'place')).toEqual([]);
  });

  it.each([1, 2, 3])('a random scribble (seed %i)', (seed) => {
    expect(passes(allStrokes(FIXTURES), (_m, rnd) => F.scribble(rnd), seed)).toEqual([]);
  });

  it.each([
    ['こ', 1, 2], ['こ', 2, 1], ['十', 1, 2], ['十', 2, 1], ['人', 1, 2], ['日', 1, 2], ['日', 3, 4], ['口', 1, 3],
    ['い', 1, 2], ['た', 1, 4], ['ふ', 3, 4], ['ㅏ', 1, 2], ['ㅂ', 1, 2], ['ㅍ', 2, 3], ['ㅎ', 1, 2], ['ㅜ', 1, 2],
  ])('%s: stroke %i drawn where stroke %i was expected', (c, drawn, expected) => {
    expect(checkStroke(strokeOf(c, expected), strokeOf(c, drawn)).ok).toBe(false);
  });
});

describe('every bundled stroke (all kana, 16 kanji, all Hangul)', () => {
  const KANJI = '日人水口九十木手力目山川女子金雨';
  const ALL = [...Object.keys(JA_STROKES).filter((c) => !/[一-鿿]/.test(c)), ...KANJI, ...Object.keys(KO_STROKES)];
  const strokes = allStrokes(ALL);
  const passRate = (redraw: Redraw, seed = 1) => {
    const rnd = F.seeded(seed);
    return strokes.filter(([c, n]) => checkStroke(strokeOf(c, n), redraw(strokeOf(c, n), rnd)).ok).length / strokes.length;
  };

  it('covers several hundred strokes', () => {
    expect(strokes.length).toBeGreaterThan(600);
  });

  // Honest variants: at most 1 stroke in 200 may fail (the odd 20-unit hook under heavy wobble).
  it.each<[string, Redraw]>([
    ['jitter', (m, rnd) => F.jitter(m, rnd, 3.5)],
    ['offset', (m, rnd) => F.shift(m, rnd() < 0.5 ? 6 : -6, rnd() < 0.5 ? 6 : -6)],
    ['scale', (m, rnd) => F.scale(m, rnd() < 0.5 ? 0.85 : 1.15)],
    ['rotation', (m, rnd) => F.rotate(m, rnd() < 0.5 ? -8 : 8)],
    ['wobble', (m, rnd) => F.wobble(m, rnd, 3.5)],
  ])('honest %s passes at least 99.5%% of strokes', (_name, redraw) => {
    expect(passRate(redraw)).toBeGreaterThanOrEqual(0.995);
  });

  it.each<[string, Redraw]>([
    ['reversed', F.reverse],
    ['moved far', (m) => F.shift(m, 35, 20)],
    ['scribble', (_m, rnd) => F.scribble(rnd)],
  ])('%s fails every stroke', (_name, redraw) => {
    expect(passRate(redraw)).toBe(0);
  });
});

describe('held-out kanji (not used to tune the tolerances)', () => {
  // The tolerances were tuned on all kana, all Hangul and the 16 kanji of the block above. Every other bundled kanji
  // is new to them, and the seeds differ from every seed used above.
  const TUNED = new Set([...'日人水口九十木手力目山川女子金雨']);
  const held = Object.keys(JA_STROKES).filter((c) => /[一-鿿]/.test(c) && !TUNED.has(c));
  const strokes = allStrokes(held);
  const SEEDS = [101, 102, 103];
  const rate = (keep: (c: string, n: number) => boolean, redraw: Redraw, seed: number) => {
    const rnd = F.seeded(seed);
    const used = strokes.filter(([c, n]) => keep(c, n));
    return used.filter(([c, n]) => checkStroke(strokeOf(c, n), redraw(strokeOf(c, n), rnd)).ok).length / used.length;
  };
  const all = () => true;

  it('is a real held-out set of over a thousand strokes', () => {
    expect(held.length).toBeGreaterThan(200);
    expect(strokes.length).toBeGreaterThan(1000);
  });

  it.each<[string, Redraw]>([
    ['jitter', (m, rnd) => F.jitter(m, rnd, 3.5)],
    ['offset', (m, rnd) => F.shift(m, rnd() < 0.5 ? 6 : -6, rnd() < 0.5 ? 6 : -6)],
    ['scale', (m, rnd) => F.scale(m, rnd() < 0.5 ? 0.85 : 1.15)],
    ['rotation', (m, rnd) => F.rotate(m, rnd() < 0.5 ? -8 : 8)],
    ['wobble', (m, rnd) => F.wobble(m, rnd, 3.5)],
  ])('honest %s passes at least 99.5%% of strokes', (_name, redraw) => {
    for (const seed of SEEDS) expect(rate(all, redraw, seed)).toBeGreaterThanOrEqual(0.995);
  });

  it.each<[string, Redraw]>([
    ['reversed', F.reverse],
    ['moved far', (m) => F.shift(m, 35, 20)],
    ['scribble', (_m, rnd) => F.scribble(rnd)],
  ])('%s fails every stroke', (_name, redraw) => {
    for (const seed of SEEDS) expect(rate(all, redraw, seed)).toBe(0);
  });

  it('half of a long stroke fails', () => {
    const long = (c: string, n: number) => F.pathLength(strokeOf(c, n)) >= 30;
    for (const seed of SEEDS) expect(rate(long, (m) => F.truncate(m, 0.5), seed)).toBe(0);
  });
});

describe('what passes by design (the claims in the calibration notes of strokes.ts)', () => {
  it.each([['こ', 2], ['さ', 3]] as const)('a straight line for the gentle curve %s stroke %i is "good", not "perfect"', (c, n) => {
    const m = strokeOf(c, n);
    expect(checkStroke(m, F.straight(m[0], m[m.length - 1]))).toMatchObject({ ok: true, grade: 'good' });
  });

  it('half of a small dot (ㅎ stroke 1) passes: dots are judged on length, place and direction only', () => {
    expect(checkStroke(strokeOf('ㅎ', 1), F.truncate(strokeOf('ㅎ', 1), 0.5)).ok).toBe(true);
  });

  it('one of the two long parallel strokes of the squeezed vowel ㅞ drawn for the other passes', () => {
    expect(checkStroke(strokeOf('ㅞ', 5), strokeOf('ㅞ', 4)).ok).toBe(true);
    expect(checkStroke(strokeOf('ㅞ', 4), strokeOf('ㅞ', 5)).ok).toBe(true);
  });
});

describe('performance', () => {
  it('checks 400 strokes in well under a 16 ms frame each', () => {
    const rnd = F.seeded(3);
    const cases = allStrokes(FIXTURES).map(([c, n]) => [strokeOf(c, n), F.wobble(strokeOf(c, n), rnd, 3.5)] as const);
    const runs = Array.from({ length: 400 }, (_, i) => cases[i % cases.length]);
    for (const [m, d] of runs.slice(0, 50)) checkStroke(m, d); // warm up the JIT
    let slowest = 0;
    const t0 = performance.now();
    for (const [m, d] of runs) {
      const t = performance.now();
      checkStroke(m, d);
      slowest = Math.max(slowest, performance.now() - t);
    }
    const total = performance.now() - t0;
    expect(total).toBeLessThan(400); // about 0.16 ms each on average; the limit is 1 ms each, so a busy machine running the whole suite in parallel has headroom
    expect(slowest).toBeLessThan(16); // never a whole frame for one stroke
  });
});
