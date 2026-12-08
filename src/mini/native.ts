/**
 * The mini window's link to Rust (mini_* commands) and to the main window (events, see src/lib/miniProtocol.ts).
 * Everything that arrives is validated: the selection text in particular is untrusted and only ever rendered as text.
 */
import { invoke } from '@tauri-apps/api/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { createRequester, MINI_REQUEST, MINI_RESPONSE, type Requester } from '../lib/miniProtocol';
import type { LangId } from '../lib/types';

export type Problem = 'no-selection' | 'empty-clipboard' | 'clipboard-busy' | 'clipboard-kept' | 'unsupported';
export type MiniMode =
  | { mode: 'review' }
  | { mode: 'lookup'; text: string; truncated: boolean; lang: LangId | null; candidates: string[] }
  | { mode: 'lookupProblem'; problem: Problem };

export interface Appearance { theme: 'system' | 'light' | 'dark'; accent: string; language: LangId }

const PROBLEMS: readonly Problem[] = ['no-selection', 'empty-clipboard', 'clipboard-busy', 'clipboard-kept', 'unsupported'];
/** Same caps as src-tauri/src/desktop/selection.rs (MAX_CHARS) and deinflect.rs. */
const MAX_TEXT = 64;
const MAX_CANDIDATES = 40;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isLang = (v: unknown): v is LangId => v === 'ja' || v === 'ko';

export function parseMode(v: unknown): MiniMode | null {
  if (!isRecord(v)) return null;
  if (v.mode === 'review') return { mode: 'review' };
  if (v.mode === 'lookupProblem') return PROBLEMS.includes(v.problem as Problem) ? { mode: 'lookupProblem', problem: v.problem as Problem } : null;
  if (v.mode === 'lookup' && typeof v.text === 'string' && v.text.length > 0) {
    const candidates = Array.isArray(v.candidates) ? v.candidates.filter((c): c is string => typeof c === 'string' && c.length <= MAX_TEXT * 2).slice(0, MAX_CANDIDATES) : [];
    return { mode: 'lookup', text: [...v.text].slice(0, MAX_TEXT).join(''), truncated: v.truncated === true, lang: isLang(v.lang) ? v.lang : null, candidates };
  }
  return null;
}

export function parseAppearance(v: unknown): Appearance {
  const a = isRecord(v) ? v : {};
  return {
    theme: a.theme === 'light' || a.theme === 'dark' ? a.theme : 'system',
    accent: typeof a.accent === 'string' ? a.accent : '',
    language: isLang(a.language) ? a.language : 'ja',
  };
}

export async function miniInit(): Promise<{ mode: MiniMode | null; appearance: Appearance }> {
  const r = await invoke<unknown>('mini_init');
  const rec = isRecord(r) ? r : {};
  return { mode: parseMode(rec.request), appearance: parseAppearance(rec.appearance) };
}

const report = (what: string) => (e: unknown) => console.error(`mini: ${what} failed`, e);

export const miniReady = (): void => { invoke('mini_ready').catch(report('ready')); };
export const miniClose = (): void => { invoke('mini_close').catch(report('close')); };
export const openMain = (page: 'flashcards' | 'vocab' | 'dashboard' | 'settings'): void => { invoke('mini_open_main', { page }).catch(report('open main')); };

/** Calls `on` when Rust reuses this window for a new hotkey press. Returns an unsubscribe function. */
export function onRefresh(on: () => void): () => void {
  let un: (() => void) | undefined;
  let cancelled = false;
  listen('mini:refresh', () => on()).then((u) => { if (cancelled) u(); else un = u; }).catch(report('listen'));
  return () => { cancelled = true; un?.(); };
}

/** Request/response with the main window; resolves once the response listener is in place. */
export async function connectToMain(): Promise<Requester> {
  const handlers = new Set<(raw: unknown) => void>();
  await listen<unknown>(MINI_RESPONSE, (e) => { for (const h of handlers) h(e.payload); });
  return createRequester({
    send: (req) => emitTo('main', MINI_REQUEST, req),
    subscribe: (on) => { handlers.add(on); return () => { handlers.delete(on); }; },
  });
}
