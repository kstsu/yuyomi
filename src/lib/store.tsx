import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppState, DayActivity, LangId, LangProgress } from './types';
import { defaultState, emptyDay, getProgress } from './defaults';
import { installFlushHandlers, loadBackup, loadState, saveState, setSaveBlocked } from './storage';
import { dayKey } from './dates';
import { addLearned, addMistake, type NewMistake } from './notebook';
import { loadLanguage } from '../languages';
import type { LanguageConfig } from '../languages/types';

/** The numeric per-day counters of DayActivity. */
export type DayCounter = Exclude<keyof DayActivity, 'learned'>;

/** Generic pages; language modules (e.g. "ja-kana") are also valid page ids. */
export type Page =
  | 'dashboard' | 'path' | 'flashcards' | 'vocab' | 'grammar'
  | 'listening' | 'pronunciation' | 'journal' | 'mistakes' | 'activity' | 'settings' | 'help' | 'about' | (string & {});

export interface PronTarget { text: string; reading: string; meaning?: string; alternatives?: string[] }
export type SettingsTab = 'language' | 'goals' | 'appearance' | 'sound' | 'desktop' | 'backup';
/** vocabId and kanji come from search: the page scrolls to that item and marks it. */
export interface NavParams { target?: PronTarget; lessonId?: string; vocabId?: string; kanji?: string; settingsTab?: SettingsTab }

/** Set when saved progress could not be loaded; saving stays blocked until the user decides. */
export interface LoadProblem { message: string; copyName: string | null; hasBackup: boolean }

interface Ctx {
  state: AppState;
  ready: boolean;
  /** The active language's full config; null until its data chunk has loaded. */
  activeLang: LanguageConfig | null;
  langError: string | null;
  loadProblem: LoadProblem | null;
  retryLoad: () => void;
  startFresh: () => void;
  restoreBackup: () => Promise<boolean>;
  update: (fn: (s: AppState) => AppState) => void;
  page: Page;
  params: NavParams;
  nav: (p: Page, params?: NavParams) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaultState);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState<Page>('dashboard');
  const [params, setParams] = useState<NavParams>({});
  const [loadProblem, setLoadProblem] = useState<LoadProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [activeLang, setActiveLang] = useState<LanguageConfig | null>(null);
  const [langError, setLangError] = useState<string | null>(null);
  const langId = state.settings.language;

  // Language data is loaded on demand; until it arrives the previous language (if any) stays active.
  useEffect(() => {
    let cancelled = false;
    loadLanguage(langId).then((l) => { if (!cancelled) { setActiveLang(l); setLangError(null); } })
      .catch((e) => { console.error(e); if (!cancelled) setLangError(String(e?.message ?? e)); });
    return () => { cancelled = true; };
  }, [langId]);

  useEffect(() => {
    installFlushHandlers();
    let cancelled = false;
    setSaveBlocked(true);
    loadState().then(async (r) => {
      if (cancelled) return;
      if (r.ok) {
        setState(r.state);
        setLoadProblem(null);
        setSaveBlocked(false);
      } else {
        // Keep saving blocked: the next change must not overwrite the data we failed to read.
        setLoadProblem({ message: r.message, copyName: r.copyName, hasBackup: !!(await loadBackup()) });
      }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [attempt]);

  // saveState keeps the latest value itself; it ignores calls while saving is blocked.
  useEffect(() => { if (ready) saveState(state); }, [state, ready]);

  const retryLoad = useCallback(() => { setReady(false); setAttempt((n) => n + 1); }, []);
  const startFresh = useCallback(() => {
    setState(defaultState());
    setLoadProblem(null);
    setSaveBlocked(false);
  }, []);
  const restoreBackup = useCallback(async () => {
    const b = await loadBackup();
    if (!b) return false;
    setState(b);
    setLoadProblem(null);
    setSaveBlocked(false);
    return true;
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => setState(fn), []);
  const nav = useCallback((p: Page, prm: NavParams = {}) => { setPage(p); setParams(prm); }, []);

  const value = useMemo(() => ({ state, ready, activeLang, langError, loadProblem, retryLoad, startFresh, restoreBackup, update, page, params, nav }),
    [state, ready, activeLang, langError, loadProblem, retryLoad, startFresh, restoreBackup, update, page, params, nav]);
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function updateLangProgress(s: AppState, lang: LangId, fn: (p: LangProgress) => LangProgress): AppState {
  return { ...s, progress: { ...s.progress, [lang]: fn(getProgress(s, lang)) } };
}

/** The active language's config and progress, plus updaters scoped to it. */
export function useLang() {
  const { state, update, activeLang } = useApp();
  if (!activeLang) throw new Error('useLang called before the language finished loading');
  const lang: LanguageConfig = activeLang;
  const id = lang.id;
  const progress = getProgress(state, id);
  const updateProgress = useCallback((fn: (p: LangProgress) => LangProgress) => update((s) => updateLangProgress(s, id, fn)), [update, id]);
  /** Adds to today's counters; `learned` lists characters or words learned just now (for the study record). */
  const logActivity = useCallback((delta: Partial<Record<DayCounter, number>>, learned?: string[]) => updateProgress((p) => {
    const k = dayKey();
    const cur = p.activity[k] ?? emptyDay();
    let next: DayActivity = { ...cur };
    for (const [key, v] of Object.entries(delta) as [DayCounter, number][]) next[key] = (cur[key] ?? 0) + v;
    if (learned?.length) next = addLearned(next, learned);
    return { ...p, activity: { ...p.activity, [k]: next } };
  }), [updateProgress]);
  /** Writes a wrong answer into the mistakes notebook. */
  const logMistake = useCallback((m: NewMistake) => updateProgress((p) => ({ ...p, mistakes: addMistake(p.mistakes, m, dayKey()) })), [updateProgress]);
  return { lang, progress, updateProgress, logActivity, logMistake };
}
