import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  BookOpenText, CalendarDots, Cards, GearSix, Headphones, House, Info, Microphone, Notebook, Path, PenNib, Question, TextAa,
  WarningCircle, IconContext, type Icon,
} from './components/icons';
import { AppProvider, useApp, useLang, updateLangProgress, type Page } from './lib/store';
import { LANGUAGES } from './languages';
import { setAudioContext } from './lib/tts';
import { isTauri } from './lib/storage';
import { dayKey } from './lib/dates';
import { emptyDay } from './lib/defaults';
import { accentVars } from './lib/color';
import type { LangId, Theme } from './lib/types';
import { Dashboard } from './features/dashboard/Dashboard';
import { Onboarding } from './features/onboarding/Onboarding';
import { Recovery } from './components/Recovery';
import { PageSkeleton } from './components/common';
import { MotionButton, NavPill, PageTransition, Skel } from './components/motion';

// Everything except the home page is split into its own chunk and fetched when first opened.
const lazyPage = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));
const LearningPath = lazyPage(() => import('./features/path/LearningPath'), 'LearningPath');
const Flashcards = lazyPage(() => import('./features/flashcards/Flashcards'), 'Flashcards');
const VocabPage = lazyPage(() => import('./features/vocab/VocabPage'), 'VocabPage');
const GrammarPage = lazyPage(() => import('./features/grammar/GrammarPage'), 'GrammarPage');
const ListeningPage = lazyPage(() => import('./features/listening/ListeningPage'), 'ListeningPage');
const PronunciationPage = lazyPage(() => import('./features/pronunciation/PronunciationPage'), 'PronunciationPage');
const ActivityPage = lazyPage(() => import('./features/activity/ActivityPage'), 'ActivityPage');
const SettingsPage = lazyPage(() => import('./features/settings/SettingsPage'), 'SettingsPage');
const HelpPage = lazyPage(() => import('./features/help/HelpPage'), 'HelpPage');
const AboutPage = lazyPage(() => import('./features/about/AboutPage'), 'AboutPage');

const PAGES: Record<string, ComponentType> = {
  dashboard: Dashboard, path: LearningPath, flashcards: Flashcards, vocab: VocabPage, grammar: GrammarPage,
  listening: ListeningPage, pronunciation: PronunciationPage, activity: ActivityPage, settings: SettingsPage,
  help: HelpPage, about: AboutPage,
};

const NON_STUDY = new Set(['settings', 'help', 'about', 'activity', 'path', 'dashboard']);

/** One icon per page (Phosphor, regular weight everywhere). Language modules are looked up by id. */
const NAV_ICONS: Record<string, Icon> = {
  dashboard: House, path: Path, flashcards: Cards, vocab: BookOpenText, grammar: Notebook, listening: Headphones,
  pronunciation: Microphone, activity: CalendarDots, settings: GearSix, help: Question, about: Info,
  'ja-kana': TextAa, 'ja-kanji': PenNib, 'ko-hangul': TextAa,
};

/** Icons inherit the text size and are hidden from screen readers (the visible label names the control). */
const ICONS = { weight: 'regular', size: '1em', 'aria-hidden': true } as const;

/** Before settings and language data are ready: the app's shape, without content. */
const ShellSkeleton = () => (
  <div className="skeleton-shell" role="status" aria-label="Loading">
    <aside>{[60, 80, 70, 75, 65, 70, 80, 60].map((w, i) => <Skel key={i} className="line" style={{ width: `${w}%` }} />)}</aside>
    <div><PageSkeleton /></div>
  </div>
);

function Shell() {
  const { ready, activeLang, langError, loadProblem, page, nav } = useApp();
  useStudyTimer(page);
  useReminder();
  useNavigateEvent(nav);
  useTheme();

  if (!ready) return <ShellSkeleton />;
  if (loadProblem) return <Recovery />;
  if (langError && !activeLang) return <div className="content"><div className="banner error" role="alert"><WarningCircle />The language data could not be loaded: {langError}</div></div>;
  if (!activeLang) return <ShellSkeleton />;
  return <Loaded />;
}

/** The app proper: only rendered once settings and the active language's data are available. */
function Loaded() {
  const { state, page, nav, update } = useApp();
  const { lang } = useLang();
  useEffect(() => setAudioContext(lang.id, lang.ttsLocale, { settings: state.settings, native: lang.nativeAudio }), [lang, state.settings]);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setAudioErr((e as CustomEvent<string>).detail);
    window.addEventListener('audio-error', on);
    return () => window.removeEventListener('audio-error', on);
  }, []);

  const Comp = PAGES[page] ?? lang.modules.find((m) => m.id === page)?.component ?? Dashboard;

  const item = (id: Page, label: string) => {
    const NavIcon = NAV_ICONS[id] ?? TextAa;
    return (
      <li key={id}><MotionButton className={page === id ? 'nav-item active' : 'nav-item'} aria-current={page === id ? 'page' : undefined} onClick={() => nav(id)}>{page === id && <NavPill />}<NavIcon /><span>{label}</span></MotionButton></li>
    );
  };

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><span className="logo" lang={lang.id}>{lang.nativeName.slice(0, 1)}</span> Learn {lang.name}</div>
        <label className="lang-switch">
          <span>Language</span>
          <select value={state.settings.language} onChange={(e) => update((s) => ({ ...s, settings: { ...s.settings, language: e.target.value as LangId } }))}>
            {LANGUAGES.map((l) => <option key={l.id} value={l.id} disabled={!l.available}>{l.nativeName} {l.name}{l.available ? '' : ' (coming soon)'}</option>)}
          </select>
        </label>
        <ul>
          {item('dashboard', 'Home')}
          {item('path', 'Learning path')}
        </ul>
        <h2 className="nav-h">Study</h2>
        <ul>
          {lang.modules.map((m) => item(m.id, m.label))}
          {item('flashcards', 'Flashcards')}
          {item('vocab', 'Vocabulary')}
          {item('grammar', 'Grammar')}
          {item('listening', 'Listening')}
          {item('pronunciation', 'Pronunciation')}
        </ul>
        <h2 className="nav-h">You</h2>
        <ul>
          {item('activity', 'Activity')}
          {item('settings', 'Settings')}
          {item('help', 'Help')}
          {item('about', 'About')}
        </ul>
      </nav>
      <main className="content" key={lang.id}>
        {audioErr && (
          <div className="banner error" role="alert">
            <WarningCircle />
            <span className="banner-body">The audio could not be played: {audioErr}</span>
            <MotionButton className="btn small" onClick={() => { setAudioErr(null); nav('settings'); }}>Audio settings</MotionButton>
            <MotionButton className="btn small ghost" onClick={() => setAudioErr(null)}>Dismiss</MotionButton>
          </div>
        )}
        <PageTransition id={page}><Suspense fallback={<PageSkeleton />}><Comp /></Suspense></PageTransition>
      </main>
      {!state.settings.onboarded && <Onboarding />}
    </div>
  );
}

/** The tray menu emits "navigate"; the async listen() may resolve after the component is already gone. */
function useNavigateEvent(nav: (p: Page) => void) {
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<string>('navigate', (e) => nav(e.payload)))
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

/** Sends one notification per day at the reminder time if today's goal isn't met. */
function useReminder() {
  const { state, update, nav } = useApp();
  const sRef = useRef(state);
  useEffect(() => { sRef.current = state; }, [state]); // declared before the interval effect so it is current when it runs
  useEffect(() => {
    if (!isTauri()) return;
    const check = async () => {
      const s = sRef.current;
      const today = dayKey();
      if (!s.settings.reminderEnabled || s.notifiedOn === today) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (hhmm < s.settings.reminderTime) return;
      const reviews = Object.values(s.progress).reduce((n, p) => n + (p?.activity[today]?.reviews ?? 0), 0);
      update((x) => ({ ...x, notifiedOn: today }));
      if (reviews >= s.settings.dailyGoalReviews) return;
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) n.sendNotification({ title: 'Time to study!', body: `Keep your streak going: study for ${s.settings.dailyGoalMinutes} minutes today.` });
    };
    const id = setInterval(check, 30_000);
    void check();
    return () => clearInterval(id);
  }, [update, nav]);
}

/**
 * Applies Settings > Appearance: "system" follows the OS (no attribute), otherwise html[data-theme] forces one.
 * The accent's derived colors are set inline on <html> (see lib/color.ts).
 */
function useTheme() {
  const { state } = useApp();
  const theme: Theme = state.settings.theme;
  const accent = state.settings.accent;
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(accentVars(accent))) root.style.setProperty(k, v);
  }, [accent]);
}

export default function App() {
  return <IconContext.Provider value={ICONS}><AppProvider><Shell /></AppProvider></IconContext.Provider>;
}
