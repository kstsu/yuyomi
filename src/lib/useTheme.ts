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
  // Until saved settings load, leave <html> as public/theme-boot.js set it: the default state would flash dark.
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    morph();
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme, ready, morph]);
  // Copy for theme-boot.js (theme and accent), which applies it before the next start paints.
  useEffect(() => { mirrorForBoot(localStorage, { ready, loadProblem, theme, accent }); }, [ready, loadProblem, theme, accent]);
  useEffect(() => {
    if (!ready) return;
    const root = document.documentElement;
    morph();
    for (const [k, v] of Object.entries(accentVars(accent))) root.style.setProperty(k, v);
  }, [accent, ready, morph]);
  // Runs after the two effects above once settings load, so the app opens without a blend.
  useEffect(() => { if (ready) markReady(); }, [ready, markReady]);
}

/** How long colours take to blend when the theme or accent changes (keep in sync with tokens.css .theme-morph). */
const THEME_MORPH_MS = 500;

/**
 * Smooth theme/accent switch: for a moment every element blends its colours instead of snapping,
 * so switching to light mode never flashes. Skipped on first render (no animation on app start).
 */
function useThemeMorph() {
  const ready = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const morph = useCallback(() => {
    if (!ready.current) return;
    const root = document.documentElement;
    root.classList.add('theme-morph');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => root.classList.remove('theme-morph'), THEME_MORPH_MS + 50);
  }, []);
  const markReady = useCallback(() => { ready.current = true; }, []);
  return { morph, markReady };
}
