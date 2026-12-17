import { useCallback, useEffect, useRef } from 'react';
import { useApp } from './store';
import { accentVars } from './color';
import { mirrorForBoot } from './themeBoot';
import type { Theme } from './types';

/**
 * Applies Settings > Appearance: "system" follows the OS (no attribute), otherwise html[data-theme] forces one.
 * The accent's derived colors are set inline on <html> (see lib/color.ts).
 */
export function useTheme() {
  const { state, ready, loadProblem } = useApp();
  const theme: Theme = state.settings.theme;
  const accent = state.settings.accent;
  const { morph, markReady } = useThemeMorph();
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    morph();
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme, ready, morph]);
  useEffect(() => { mirrorForBoot(localStorage, { ready, loadProblem, theme, accent }); }, [ready, loadProblem, theme, accent]);
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    morph();
    for (const [k, v] of Object.entries(accentVars(accent))) root.style.setProperty(k, v);
  }, [accent, ready, morph]);
  useEffect(() => { if (ready) markReady(); }, [ready, markReady]);
}

const THEME_MORPH_MS = 500;

function useThemeMorph() {
  const ready = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const morph = useCallback(() => {
    if (!ready.current) return;
    const root = document.documentElement;
    root.style.setProperty('--theme-morph-duration', `${THEME_MORPH_MS}ms`);
    root.classList.add('theme-morph');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => root.classList.remove('theme-morph'), THEME_MORPH_MS + 50);
  }, []);
  const markReady = useCallback(() => { ready.current = true; }, []);
  return { morph, markReady };
}
