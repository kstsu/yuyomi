import { useEffect, useRef, useState, type ComponentType } from 'react';
import { AppProvider, useApp, useLang, updateLangProgress, type Page } from './lib/store';
import { LANGUAGES } from './languages';
import { setAudioContext } from './lib/tts';
import { isTauri } from './lib/storage';
import { dayKey } from './lib/dates';
import { emptyDay } from './lib/defaults';
import type { LangId } from './lib/types';
import { Dashboard } from './features/dashboard/Dashboard';
import { LearningPath } from './features/path/LearningPath';
import { Flashcards } from './features/flashcards/Flashcards';
import { VocabPage } from './features/vocab/VocabPage';
import { GrammarPage } from './features/grammar/GrammarPage';
import { ListeningPage } from './features/listening/ListeningPage';
import { PronunciationPage } from './features/pronunciation/PronunciationPage';
import { ActivityPage } from './features/activity/ActivityPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { HelpPage } from './features/help/HelpPage';
import { AboutPage } from './features/about/AboutPage';
import { Onboarding } from './features/onboarding/Onboarding';

const PAGES: Record<string, ComponentType> = {
  dashboard: Dashboard, path: LearningPath, flashcards: Flashcards, vocab: VocabPage, grammar: GrammarPage,
  listening: ListeningPage, pronunciation: PronunciationPage, activity: ActivityPage, settings: SettingsPage,
  help: HelpPage, about: AboutPage,
};

const NON_STUDY = new Set(['settings', 'help', 'about', 'activity', 'path', 'dashboard']);

function Shell() {
  const { state, ready, page, nav, update } = useApp();
  const { lang } = useLang();
  useEffect(() => setAudioContext(lang.id, lang.ttsLocale, { settings: state.settings, native: lang.nativeAudio }), [lang, state.settings]);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setAudioErr((e as CustomEvent<string>).detail);
    window.addEventListener('audio-error', on);
    return () => window.removeEventListener('audio-error', on);
  }, []);
  useStudyTimer(page);
  useReminder();
  useEffect(() => {
    if (!isTauri()) return;
    let un: (() => void) | undefined;
    import('@tauri-apps/api/event').then(({ listen }) => listen<string>('navigate', (e) => nav(e.payload)).then((u) => { un = u; }));
    return () => un?.();
  }, [nav]);

  if (!ready) return <div className="loading">Loading…</div>;
  const Comp = PAGES[page] ?? lang.modules.find((m) => m.id === page)?.component ?? Dashboard;

  const item = (id: Page, label: string) => (
    <li key={id}><button className={page === id ? 'nav-item active' : 'nav-item'} aria-current={page === id ? 'page' : undefined} onClick={() => nav(id)}>{label}</button></li>
  );

  return (
    <div className="app">
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><span className="logo" lang={lang.id}>{lang.nativeName.slice(0, 1)}</span> Learn {lang.name}</div>
        <label className="lang-switch">
          <span className="sr-only">Language</span>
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
      <main className="content" key={state.settings.language}>
        {audioErr && (
          <div className="banner error" role="alert">
            Couldn't play audio: {audioErr}
            <button className="btn small" onClick={() => { setAudioErr(null); nav('settings'); }}>Audio settings</button>
            <button className="btn small" onClick={() => setAudioErr(null)}>Dismiss</button>
          </div>
        )}
        <Comp />
      </main>
      {!state.settings.onboarded && <Onboarding />}
    </div>
  );
}

/** Counts study seconds while the window is visible, the user interacted recently, and a study page is open. */
function useStudyTimer(page: string) {
  const { update, state } = useApp();
  const lastInput = useRef(Date.now());
  const lang = state.settings.language;
  useEffect(() => {
    const bump = () => { lastInput.current = Date.now(); };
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
  sRef.current = state;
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
      if (ok) n.sendNotification({ title: 'Time to study!', body: `Keep your streak going — ${s.settings.dailyGoalMinutes} minutes today.` });
    };
    const id = setInterval(check, 30_000);
    void check();
    return () => clearInterval(id);
  }, [update, nav]);
}

export default function App() {
  return <AppProvider><Shell /></AppProvider>;
}
