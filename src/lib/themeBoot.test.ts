// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import bootScript from '../../public/theme-boot.js?raw';
import { ACCENT_BOOT_KEY, THEME_BOOT_KEY, mirrorForBoot } from './themeBoot';
import { accentVars } from './color';

const fake = () => {
  const data = new Map<string, string>();
  return { data, setItem: (k: string, v: string) => { data.set(k, v); } };
};

describe('mirrorForBoot', () => {
  it('writes the theme and the accent colors once settings are loaded', () => {
    const s = fake();
    expect(mirrorForBoot(s, { ready: true, loadProblem: null, theme: 'light', accent: '#3f63ad' })).toBe(true);
    expect(s.data.get(THEME_BOOT_KEY)).toBe('light');
    expect(JSON.parse(s.data.get(ACCENT_BOOT_KEY)!)).toEqual(accentVars('#3f63ad'));
  });

  it('writes nothing before the settings have loaded', () => {
    const s = fake();
    expect(mirrorForBoot(s, { ready: false, loadProblem: null, theme: 'dark', accent: '#3f63ad' })).toBe(false);
    expect(s.data.size).toBe(0);
  });

  it('keeps the previous copy while a data problem is shown (defaults must not replace it)', () => {
    const s = fake();
    s.data.set(THEME_BOOT_KEY, 'light');
    expect(mirrorForBoot(s, { ready: true, loadProblem: { kind: 'damaged' }, theme: 'dark', accent: '#c8372d' })).toBe(false);
    expect(s.data.get(THEME_BOOT_KEY)).toBe('light');
    expect(s.data.has(ACCENT_BOOT_KEY)).toBe(false);
  });

  it('does not throw when storage refuses the write', () => {
    const broken = { setItem: () => { throw new Error('quota'); } };
    expect(mirrorForBoot(broken, { ready: true, loadProblem: null, theme: 'dark', accent: '#c8372d' })).toBe(false);
  });
});

// theme-boot.js runs before any module, so it has to repeat the storage keys instead of importing them.
it('theme-boot.js applies what mirrorForBoot saved', () => {
  localStorage.clear();
  mirrorForBoot(localStorage, { ready: true, loadProblem: null, theme: 'light', accent: '#3f63ad' });
  new Function(bootScript)();
  const root = document.documentElement;
  expect(root.dataset.theme).toBe('light');
  for (const [name, value] of Object.entries(accentVars('#3f63ad'))) expect(root.style.getPropertyValue(name)).toBe(value);
});
