// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { accentVars } from './color';
import { ACCENT_BOOT_KEY, THEME_BOOT_KEY } from './themeBoot';
import type { Theme } from './types';

const app = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('./store', () => ({ useApp: () => app.value }));

import { useTheme } from './useTheme';

const settings = (theme: Theme, accent = '#3f63ad') => ({ theme, accent });
const set = (theme: Theme, opts: { ready?: boolean; loadProblem?: unknown; accent?: string } = {}) => {
  app.value = { state: { settings: settings(theme, opts.accent) }, ready: opts.ready ?? true, loadProblem: opts.loadProblem ?? null };
};
const html = document.documentElement;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  html.removeAttribute('data-theme');
  html.removeAttribute('style');
  html.className = '';
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useTheme before the settings have loaded', () => {
  it('leaves the theme the boot script set, and writes no copy', () => {
    html.dataset.theme = 'light';
    set('dark', { ready: false });
    renderHook(() => useTheme());
    expect(html.dataset.theme).toBe('light');
    expect(html.style.getPropertyValue('--color-accent')).toBe('');
    expect(localStorage.getItem(THEME_BOOT_KEY)).toBeNull();
    expect(localStorage.getItem(ACCENT_BOOT_KEY)).toBeNull();
  });

  it('applies the saved theme and accent once they load, without a colour blend', () => {
    html.dataset.theme = 'light';
    set('dark', { ready: false });
    const { rerender } = renderHook(() => useTheme());
    set('dark', { ready: true });
    rerender();
    expect(html.dataset.theme).toBe('dark');
    expect(html.classList.contains('theme-morph')).toBe(false);
  });
});

describe('useTheme once loaded', () => {
  it('forces a theme with data-theme, and "system" removes it', () => {
    set('light');
    const { rerender } = renderHook(() => useTheme());
    expect(html.dataset.theme).toBe('light');
    set('system');
    rerender();
    expect(html.hasAttribute('data-theme')).toBe(false);
  });

  it('sets the accent colours on the page', () => {
    set('dark', { accent: '#3f63ad' });
    renderHook(() => useTheme());
    for (const [k, v] of Object.entries(accentVars('#3f63ad'))) expect(html.style.getPropertyValue(k)).toBe(v);
  });

  it('blends colours briefly when the theme changes later, then stops', () => {
    set('light');
    const { rerender } = renderHook(() => useTheme());
    set('dark');
    rerender();
    expect(html.classList.contains('theme-morph')).toBe(true);
    const blendMs = parseFloat(html.style.getPropertyValue('--theme-morph-duration'));
    expect(blendMs).toBeGreaterThan(0);
    act(() => { vi.advanceTimersByTime(blendMs); });
    expect(html.classList.contains('theme-morph')).toBe(true);
    act(() => { vi.advanceTimersByTime(100); });
    expect(html.classList.contains('theme-morph')).toBe(false);
  });
});

describe('useTheme startup copy', () => {
  it('saves the theme and accent for the next start', () => {
    set('light', { accent: '#3f63ad' });
    renderHook(() => useTheme());
    expect(localStorage.getItem(THEME_BOOT_KEY)).toBe('light');
    expect(JSON.parse(localStorage.getItem(ACCENT_BOOT_KEY)!)).toEqual(accentVars('#3f63ad'));
  });

  it('updates the copy when the theme changes', () => {
    set('light');
    const { rerender } = renderHook(() => useTheme());
    set('dark');
    rerender();
    expect(localStorage.getItem(THEME_BOOT_KEY)).toBe('dark');
  });

  it('keeps the previous copy while a data problem is shown', () => {
    localStorage.setItem(THEME_BOOT_KEY, 'light');
    set('dark', { loadProblem: { kind: 'damaged' } });
    renderHook(() => useTheme());
    expect(localStorage.getItem(THEME_BOOT_KEY)).toBe('light');
  });
});
