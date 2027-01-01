/**
 * Accent color math (no dependencies). The user picks one accent hex in Settings > Appearance; everything that
 * is tinted (buttons, focus ring, links, the seal mark, heatmap stamps) is derived from it here, for both themes.
 *
 * Contrast is WCAG 2.x relative luminance. Text-colored accent is nudged darker (light theme) or lighter (dark
 * theme) until it reaches 4.5:1 on the paper, so any custom color stays readable as text.
 */

export const HEX_RE = /^#[0-9a-f]{6}$/;

/** Paper (page background) of each theme. Keep in sync with --color-bg in tokens.css. */
export const PAPER = { light: '#f6f7f8', dark: '#141517' } as const;
/** Ink (body text) of each theme. Keep in sync with --color-text in tokens.css. */
export const INK = { light: '#1b1c1e', dark: '#e9eaec' } as const;

/**
 * No accent color: each theme's own ink (near-black on light paper, off-white on dark). Saved as the light ink and
 * turned into the right ink per theme by accentFor().
 */
export const INK_ACCENT = INK.light;
export const SEAL_RED = '#c8372d';
export const DEFAULT_ACCENT: string = INK_ACCENT;

export interface AccentPreset { id: string; label: string; native: string; hex: string }
/** Traditional Japanese color names. All pass 3:1 against both papers. */
export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'sumi', label: 'Ink', native: '墨', hex: INK_ACCENT },
  { id: 'shu', label: 'Seal red', native: '朱', hex: SEAL_RED },
  { id: 'ai', label: 'Indigo', native: '藍', hex: '#3f63ad' },
  { id: 'matcha', label: 'Matcha', native: '抹茶', hex: '#557a36' },
  { id: 'kincha', label: 'Gold', native: '金茶', hex: '#b5852f' },
  { id: 'ume', label: 'Plum', native: '梅', hex: '#a8456b' },
  { id: 'nezumi', label: 'Slate', native: '鼠', hex: '#5a6b7d' },
];

type Rgb = [number, number, number];

/** "#abc" / "#AABBCC" / "aabbcc" to lowercase "#aabbcc"; null when it is not a hex color. */
export function normalizeHex(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  let s = v.trim().toLowerCase();
  if (!s.startsWith('#')) s = `#${s}`;
  if (/^#[0-9a-f]{3}$/.test(s)) s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return HEX_RE.test(s) ? s : null;
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  const c = (x: number) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function luminance(hex: string): number {
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Linear mix in sRGB: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** Moves `hex` toward `toward` in small steps until it reaches `min` contrast against `bg` (or gets there). */
export function ensureContrast(hex: string, bg: string, min: number, toward: string): string {
  let out = hex;
  for (let t = 0.05; contrast(out, bg) < min && t <= 1; t += 0.05) out = mix(hex, toward, t);
  return out;
}

/** Near-white used for text on filled accents (brighter than the dark theme's body text). */
export const ON_FILL_LIGHT = '#fbfbfc';

/** Near-black or near-white text on a filled accent, whichever reads better. */
export function textOn(fill: string): string {
  return contrast(fill, ON_FILL_LIGHT) >= contrast(fill, INK.light) ? ON_FILL_LIGHT : INK.light;
}

export interface AccentCheck { light: number; dark: number; ok: boolean }
/** UI-component contrast (WCAG 1.4.11) of the raw accent against both papers. */
export function checkAccent(hex: string): AccentCheck {
  const light = contrast(hex, PAPER.light), dark = contrast(hex === INK_ACCENT ? INK.dark : hex, PAPER.dark);
  return { light, dark, ok: light >= 3 && dark >= 3 };
}

/** The accent as a fill (3:1) and as text (4.5:1) on one theme's paper, e.g. for drawing the year poster. */
export function accentFor(input: string, theme: 'light' | 'dark'): { solid: string; text: string; on: string } {
  const hex = normalizeHex(input) ?? DEFAULT_ACCENT;
  if (hex === INK_ACCENT) return { solid: INK[theme], text: INK[theme], on: PAPER[theme] };
  const solid = ensureContrast(hex, PAPER[theme], 3, INK[theme]);
  return { solid, text: ensureContrast(solid, PAPER[theme], 4.5, INK[theme]), on: textOn(solid) };
}

/**
 * CSS custom properties for an accent, written as light-dark(light, dark) so the "system" theme keeps working.
 * Applied inline on <html> by the app; tokens.css holds the same values for the default ink.
 */
export function accentVars(input: string): Record<string, string> {
  const ld = (l: string, d: string) => `light-dark(${l}, ${d})`;
  // Filled shapes (buttons, stamps): the color itself, made just distinct enough from the paper if needed.
  // Text and icons: 4.5:1 on the paper.
  const { solid: solidL, text: textL, on: onL } = accentFor(input, 'light');
  const { solid: solidD, text: textD, on: onD } = accentFor(input, 'dark');
  // Hover moves a color toward the ink; ink itself moves toward the paper, or nothing would change.
  const hoverL = mix(solidL, solidL === INK.light ? PAPER.light : INK.light, 0.14);
  const hoverD = mix(solidD, solidD === INK.dark ? PAPER.dark : INK.dark, 0.14);
  return {
    '--color-accent': ld(textL, textD),
    '--color-accent-solid': ld(solidL, solidD),
    '--color-accent-solid-hover': ld(hoverL, hoverD),
    '--color-on-accent': ld(onL, onD),
    '--color-on-accent-hover': ld(textOn(hoverL), textOn(hoverD)),
    '--color-accent-subtle': ld(mix(PAPER.light, solidL, 0.1), mix(PAPER.dark, solidD, 0.16)),
    '--color-accent-muted': ld(mix(PAPER.light, solidL, 0.45), mix(PAPER.dark, solidD, 0.5)),
  };
}
