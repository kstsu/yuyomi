import { describe, expect, it } from 'vitest';
import { ACCENT_PRESETS, DEFAULT_ACCENT, INK, INK_ACCENT, ON_FILL_LIGHT, PAPER, SEAL_RED, accentVars, checkAccent, contrast, mix, normalizeHex, textOn } from './color';

/** Pulls the light and dark values out of "light-dark(#aaaaaa, #bbbbbb)". */
const pair = (v: string) => v.match(/#[0-9a-f]{6}/g)!;

describe('color helpers', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex('#C8372D')).toBe('#c8372d');
    expect(normalizeHex('abc')).toBe('#aabbcc');
    expect(normalizeHex(' #123456 ')).toBe('#123456');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
    expect(normalizeHex(42)).toBeNull();
  });

  it('computes WCAG contrast', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });

  it('body ink reads on both papers at AA', () => {
    expect(contrast(INK.light, PAPER.light)).toBeGreaterThan(14);
    expect(contrast(INK.dark, PAPER.dark)).toBeGreaterThan(14);
  });

  it('every preset passes 3:1 on both papers', () => {
    for (const p of ACCENT_PRESETS) expect(checkAccent(p.hex), p.label).toMatchObject({ ok: true });
  });

  it('seal red is readable as text on the light paper without adjustment', () => {
    expect(contrast(SEAL_RED, PAPER.light)).toBeGreaterThanOrEqual(4.5);
  });

  it('picks the better text color on a fill', () => {
    expect(textOn('#c8372d')).toBe(ON_FILL_LIGHT);
    expect(textOn('#f0d000')).toBe(INK.light);
  });

  it.each([...ACCENT_PRESETS.map((p) => p.hex), '#ffff00', '#0000ff', '#101010', '#fafafa'])('derives AA text and 3:1 fills for %s', (hex) => {
    const v = accentVars(hex);
    const [textL, textD] = pair(v['--color-accent']);
    const [solidL, solidD] = pair(v['--color-accent-solid']);
    const [onL, onD] = pair(v['--color-on-accent']);
    expect(contrast(textL, PAPER.light)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(textD, PAPER.dark)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(solidL, PAPER.light)).toBeGreaterThanOrEqual(3);
    expect(contrast(solidD, PAPER.dark)).toBeGreaterThanOrEqual(3);
    // Text on a filled button: at least the large-text minimum, AA for every preset.
    expect(contrast(onL, solidL)).toBeGreaterThanOrEqual(3);
    expect(contrast(onD, solidD)).toBeGreaterThanOrEqual(3);
  });

  it('text on preset buttons meets AA', () => {
    for (const p of ACCENT_PRESETS) {
      const v = accentVars(p.hex);
      const [solidL] = pair(v['--color-accent-solid']);
      const [onL] = pair(v['--color-on-accent']);
      expect(contrast(onL, solidL), p.label).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('ink is the text color of each theme, with paper-colored text on fills', () => {
    const v = accentVars(INK_ACCENT);
    expect(pair(v['--color-accent-solid'])).toEqual([INK.light, INK.dark]);
    expect(pair(v['--color-on-accent'])).toEqual([PAPER.light, PAPER.dark]);
  });

  it('flags a custom color that disappears into a paper', () => {
    expect(checkAccent('#fafafa').ok).toBe(false);
    expect(checkAccent('#101010').ok).toBe(false);
  });

  it('falls back to the default for invalid input', () => {
    expect(accentVars('nope')).toEqual(accentVars(DEFAULT_ACCENT));
  });
});
