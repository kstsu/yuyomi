import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { WarningCircle, IconContext } from './components/icons';
import { AppProvider, useApp, useLang, updateLangProgress, type Page } from './lib/store';
import { LANGUAGES, loadNativeAudio } from './languages';
import { setAudioContext } from './lib/tts';
import { isTauri } from './lib/storage';
import { dayKey } from './lib/dates';
import { emptyDay } from './lib/defaults';
import { accentVars } from './lib/color';
import { playSound, releaseSounds, setSoundConfig } from './lib/sounds';
import { MAIN_SECTIONS, landingPage, navTarget, railSections, sectionOf, type RailSection, type SectionId } from './lib/nav';
import type { LangId, Theme } from './lib/types';
import { Dashboard } from './features/dashboard/Dashboard';
import { Onboarding } from './features/onboarding/Onboarding';
import { Recovery } from './components/Recovery';
import { PageSkeleton } from './components/common';
import { MotionButton, PageTransition, Skel } from './components/motion';
import { TitleBar } from './components/TitleBar';
import { Rail } from './components/Rail';
import { useDesktopBridge } from './desktop/useDesktopBridge';
import { SubNav } from './components/SubNav';
import { mirrorForBoot } from './lib/themeBoot';
import { useMilestoneRecorder } from './features/activity/useMilestones';
import { useFindShortcut } from './features/search/useFindShortcut';
import { SearchHost } from './features/search/SearchHost';

// Everything except the home page is split into its own chunk and fetched when first opened.
const lazyPage = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const LearningPath = lazyPage(() => import('./features/path/LearningPath'), 'LearningPath');
const Flashcards = lazyPage(() => import('./features/flashcards/Flashcards'), 'Flashcards');
const DecksPage = lazyPage(() => import('./features/decks/DecksPage'), 'DecksPage');
const VocabPage = lazyPage(() => import('./features/vocab/VocabPage'), 'VocabPage');
const ReadingPage = lazyPage(() => import('./features/reading/ReadingPage'), 'ReadingPage');
const GrammarPage = lazyPage(() => import('./features/grammar/GrammarPage'), 'GrammarPage');
const ConjugationPage = lazyPage(() => import('./features/conjugation/ConjugationPage'), 'ConjugationPage');
const ListeningPage = lazyPage(() => import('./features/listening/ListeningPage'), 'ListeningPage');
const PronunciationPage = lazyPage(() => import('./features/pronunciation/PronunciationPage'), 'PronunciationPage');
const JournalPage = lazyPage(() => import('./features/notes/JournalPage'), 'JournalPage');
const MistakesPage = lazyPage(() => import('./features/notes/MistakesPage'), 'MistakesPage');
const ActivityPage = lazyPage(() => import('./features/activity/ActivityPage'), 'ActivityPage');
const SettingsPage = lazyPage(() => import('./features/settings/SettingsPage'), 'SettingsPage');
const HelpPage = lazyPage(() => import('./features/help/HelpPage'), 'HelpPage');
const AboutPage = lazyPage(() => import('./features/about/AboutPage'), 'AboutPage');
const StudyNowPage = lazyPage(() => import('./features/session/StudyNowPage'), 'StudyNowPage');
const ShadowingPage = lazyPage(() => import('./features/shadowing/ShadowingPage'), 'ShadowingPage');

const PAGES: Record<string, ComponentType> = {
  dashboard: Dashboard, path: LearningPath, flashcards: Flashcards, vocab: VocabPage, grammar: GrammarPage, conjugation: ConjugationPage,
  listening: ListeningPage, pronunciation: PronunciationPage, journal: JournalPage, mistakes: MistakesPage, activity: ActivityPage, settings: SettingsPage,
  help: HelpPage, about: AboutPage,
  // Study now is opened from Today (and the tray); it has no rail entry of its own, so the rail shows Today.
  'study-now': StudyNowPage,
  shadowing: ShadowingPage,
  decks: DecksPage,
  reading: ReadingPage,
};

const NON_STUDY = new Set(['settings', 'help', 'about', 'activity', 'path', 'dashboard', 'decks']);

/** Icons inherit the text size and are hidden from screen readers (the visible label names the control). */
const ICONS = { weight: 'regular', size: '1em', 'aria-hidden': true } as const;

/** Before settings and language data are ready: the app's shape (content and rail), without content. */
const ShellSkeleton = () => (
  <div className="app skeleton-shell" role="status" aria-label="Loading">
    <div className="content"><PageSkeleton /></div>
    <aside className="rail">{[0, 1, 2, 3, 4, 5, 6].map((i) => <Skel key={i} className="rail-skel" />)}</aside>
  </div>
);

/** The window: a title bar the app draws itself, then whatever state the app is in. */
function Shell() {
  const { ready, activeLang, loadProblem } = useApp();
  useTheme();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const canSearch = ready && !!activeLang && !loadProblem;
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const openSearch = useCallback(() => { if (canSearch) { setSearchFailed(false); setSearchOpen(true); } }, [canSearch]);
  useFindShortcut(openSearch);
  return (
    <div className="window">
      <TitleBar title="kotoba" />
      {ready ? <Body onSearch={openSearch} searchFailed={searchFailed} onDismissSearchFailed={() => setSearchFailed(false)} /> : <ShellSkeleton />}
      <SearchHost open={searchOpen && canSearch} onClose={closeSearch} onFailed={() => setSearchFailed(true)} />
    </div>
  );
}

function Body({ onSearch, searchFailed, onDismissSearchFailed }: { onSearch: () => void; searchFailed: boolean; onDismissSearchFailed: () => void }) {
  const { activeLang, langError, loadProblem, page, nav } = useApp();
  useStudyTimer(page);
  useNavigateEvent(nav);

  if (loadProblem) return <Recovery />;
  if (langError && !activeLang) return <div className="content"><div className="banner error" role="alert"><WarningCircle />The language data could not be loaded: {langError}</div></div>;
  if (!activeLang) return <ShellSkeleton />;
  return <Loaded onSearch={onSearch} searchFailed={searchFailed} onDismissSearchFailed={onDismissSearchFailed} />;
}

/** The app proper: only rendered once settings and the active language's data are available. */
function Loaded({ onSearch, searchFailed, onDismissSearchFailed }: { onSearch: () => void; searchFailed: boolean; onDismissSearchFailed: () => void }) {
  const { state, page, nav, update } = useApp();
  const { lang } = useLang();
  useEffect(() => setAudioContext(lang.id, lang.ttsLocale, { settings: state.settings, native: () => loadNativeAudio(lang.id) }), [lang, state.settings]);
  useEffect(() => setSoundConfig(state.settings.sounds, state.settings.soundVolume), [state.settings.sounds, state.settings.soundVolume]);
  useGoalSound();
  useReleaseWhenHidden();
  useDesktopBridge();
  useMilestoneRecorder();
  const [audioErr, setAudioErr] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setAudioErr((e as CustomEvent<string>).detail);
    window.addEventListener('audio-error', on);
    return () => window.removeEventListener('audio-error', on);
  }, []);

  // Sections of the rail; pages this build does not have are left out.
  const sections = useMemo(() => railSections(lang.modules)
    .map((s) => ({ ...s, pages: s.pages.filter((p) => p.id in PAGES || lang.modules.some((m) => m.id === p.id)) }))
    .filter((s) => s.pages.length > 0), [lang.modules]);
  const section = sectionOf(sections, page);
  const lastVisited = useRef<Partial<Record<SectionId, string>>>({});
  useEffect(() => { lastVisited.current[section.id] = page; }, [section.id, page]);
  const pick = useCallback((s: RailSection) => nav(s.id === section.id ? s.pages[0].id : landingPage(s, lastVisited.current)), [nav, section.id]);
  useSectionShortcuts(sections, pick);

  const Comp = PAGES[page] ?? lang.modules.find((m) => m.id === page)?.component ?? Dashboard;
  const setLanguage = (id: LangId) => update((s) => ({ ...s, settings: { ...s.settings, language: id } }));

  return (
    <div className="app">
      <a className="skip-link btn small" href="#rail" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('#rail [aria-current="page"]')?.focus(); }}>Go to sections</a>
      <main className="content" key={lang.id} aria-label={section.label}>
        <div className="content-inner">
          {audioErr && (
            <div className="banner error" role="alert">
              <WarningCircle />
              <span className="banner-body">The audio could not be played: {audioErr}</span>
              <MotionButton className="btn small" onClick={() => { setAudioErr(null); nav('settings'); }}>Audio settings</MotionButton>
              <MotionButton className="btn small ghost" onClick={() => setAudioErr(null)}>Dismiss</MotionButton>
            </div>
          )}
          {searchFailed && (
            <div className="banner error" role="alert">
              <WarningCircle />
              <span className="banner-body">Search could not open. Try again.</span>
              <MotionButton className="btn small ghost" onClick={onDismissSearchFailed}>Dismiss</MotionButton>
            </div>
          )}
          <SubNav section={section} page={page} onPick={(id) => nav(id)} />
          <PageTransition id={page}><Suspense fallback={<PageSkeleton />}><Comp /></Suspense></PageTransition>
        </div>
      </main>
      <Rail sections={sections} active={section.id} langId={lang.id} languages={LANGUAGES} onPick={pick} onLanguage={setLanguage} onSearch={onSearch} />
      {!state.settings.onboarded && <Onboarding />}
    </div>
  );
}

/** When the window is hidden (closed to the tray, minimized), free what only matters while someone is looking. */
function useReleaseWhenHidden() {
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'hidden') releaseSounds(); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
}

/**
 * The seal "thunk" when today's goal is reached (answers or minutes, as on Today). Only a change from not met
 * to met in the same language plays it: opening the app or switching languages never does.
 */
function useGoalSound() {
  const { state } = useApp();
  const { lang, progress } = useLang();
  const today = progress.activity[dayKey()];
  const met = (today?.reviews ?? 0) >= state.settings.dailyGoalReviews || Math.floor((today?.seconds ?? 0) / 60) >= state.settings.dailyGoalMinutes;
  const prev = useRef({ lang: lang.id, met });
  useEffect(() => {
    if (prev.current.lang === lang.id && !prev.current.met && met) playSound('goal');
    prev.current = { lang: lang.id, met };
  }, [lang.id, met]);
}

/** Ctrl+1 to Ctrl+7 open the seven rail sections from anywhere. */
function useSectionShortcuts(sections: RailSection[], pick: (s: RailSection) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > MAIN_SECTIONS.length) return;
      const s = sections.find((x) => x.id === MAIN_SECTIONS[n - 1]);
      if (!s) return;
      e.preventDefault();
      pick(s);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sections, pick]);
}

/** Rust emits "navigate" (tray, notifications, quick review); the async listen() may resolve after the component is already gone. */
function useNavigateEvent(nav: (p: Page) => void) {
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<unknown>('navigate', (e) => {
        const page = navTarget(e.payload, PAGES);
        if (page) nav(page);
      }))
      .then((un) => { if (cancelled) un(); else unlisten = un; }) // cleanup already ran: unsubscribe right away
      .catch((e) => console.error('Could not listen for navigation events', e));
    return () => { cancelled = true; unlisten?.(); };
  }, [nav]);
}

/** Counts study seconds while the window is visible, the user interacted recently, and a study page is open. */
function useStudyTimer(page: string) {
  const { update, state } = useApp();
  const lastInput = useRef(0);
  const lang = state.settings.language;
  useEffect(() => {
    const bump = () => { lastInput.current = Date.now(); };
    bump();
    window.addEventListener('pointerdown', bump);
    window.addEventListener('keydown', bump);
    const TICK = 15;
    const id = setInterval(() => {
      if (document.visibilityState !== 'visible' || NON_STUDY.has(page)) return;
      if (Date.now() - lastInput.current > 90_000) return;
      update((s) => updateLangProgress(s, lang, (p) => {
        const k = dayKey();
        const cur = p.activity[k] ?? emptyDay();
        return { ...p, activity: { ...p.activity, [k]: { ...cur, seconds: cur.seconds + TICK } } };
      }));
    }, TICK * 1000);
    return () => { clearInterval(id); window.removeEventListener('pointerdown', bump); window.removeEventListener('keydown', bump); };
  }, [page, update, lang]);
}

/**
 * Applies Settings > Appearance: "system" follows the OS (no attribute), otherwise html[data-theme] forces one.
 * The accent's derived colors are set inline on <html> (see lib/color.ts).
 */
function useTheme() {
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

export default function App() {
  return <IconContext.Provider value={ICONS}><AppProvider><Shell /></AppProvider></IconContext.Provider>;
}
