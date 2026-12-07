import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, DayActivity, LangId, LangProgress } from './types';
import { defaultState, emptyDay, getProgress } from './defaults';
import { loadState, saveState } from './storage';
import { dayKey } from './dates';
import { getLanguage } from '../languages';
import type { LanguageConfig } from '../languages/types';

/** Generic pages; language modules (e.g. "ja-kana") are also valid page ids. */
export type Page =
  | 'dashboard' | 'path' | 'flashcards' | 'vocab' | 'grammar'
  | 'listening' | 'pronunciation' | 'activity' | 'settings' | 'help' | 'about' | (string & {});

export interface PronTarget { text: string; reading: string; meaning?: string; alternatives?: string[] }
export interface NavParams { target?: PronTarget; lessonId?: string }

interface Ctx {
  state: AppState;
  ready: boolean;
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
  const loaded = useRef(false);

  useEffect(() => {
    loadState().then((s) => { setState(s); loaded.current = true; setReady(true); })
      .catch((e) => { console.error(e); loaded.current = true; setReady(true); });
  }, []);

  useEffect(() => { if (loaded.current) saveState(state); }, [state]);

  const update = useCallback((fn: (s: AppState) => AppState) => setState(fn), []);
  const nav = useCallback((p: Page, prm: NavParams = {}) => { setPage(p); setParams(prm); }, []);

  const value = useMemo(() => ({ state, ready, update, page, params, nav }), [state, ready, update, page, params, nav]);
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
  const { state, update } = useApp();
  const id = state.settings.language;
  const lang: LanguageConfig = getLanguage(id);
  const progress = getProgress(state, id);
  const updateProgress = useCallback((fn: (p: LangProgress) => LangProgress) => update((s) => updateLangProgress(s, id, fn)), [update, id]);
  const logActivity = useCallback((delta: Partial<DayActivity>) => updateProgress((p) => {
    const k = dayKey();
    const cur = p.activity[k] ?? emptyDay();
    const next: DayActivity = { ...cur };
    for (const [key, v] of Object.entries(delta) as [keyof DayActivity, number][]) next[key] = cur[key] + v;
    return { ...p, activity: { ...p.activity, [k]: next } };
  }), [updateProgress]);
  return { lang, progress, updateProgress, logActivity };
}
