/**
 * The mini window's link to Rust (mini_* commands) and to the main window (requests go through mini_send, answers come
 * back as events, see src/lib/miniProtocol.ts).
 * Everything that arrives is validated: the selection text in particular is untrusted and only ever rendered as text.
 */
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { createRequester, MINI_RESPONSE, type Requester } from '../lib/miniProtocol';
import type { LangId } from '../lib/types';

export type Problem = 'no-selection' | 'empty-clipboard' | 'clipboard-busy' | 'clipboard-kept' | 'terminal' | 'unsupported';
/** Something to tell the user besides the result (see Notice in src-tauri/src/desktop/mini.rs). */
export type Notice = 'from-terminal' | 'clipboard-not-restored';
export type MiniMode =
  | { mode: 'review' }
  | { mode: 'lookup'; text: string; truncated: boolean; lang: LangId | null; candidates: string[]; notice: Notice | null }
  | { mode: 'lookupProblem'; problem: Problem; notice: Notice | null };

export interface Appearance { theme: 'system' | 'light' | 'dark'; accent: string; language: LangId }

const PROBLEMS: readonly Problem[] = ['no-selection', 'empty-clipboard', 'clipboard-busy', 'clipboard-kept', 'terminal', 'unsupported'];
const NOTICES: readonly Notice[] = ['from-terminal', 'clipboard-not-restored'];
/** Same caps as src-tauri/src/desktop/selection.rs (MAX_CHARS) and deinflect.rs. */
const MAX_TEXT = 64;
const MAX_CANDIDATES = 40;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isLang = (v: unknown): v is LangId => v === 'ja' || v === 'ko';
const isProblem = (v: unknown): v is Problem => PROBLEMS.includes(v as Problem);
/** An unknown notice is dropped rather than failing the whole request. */
const asNotice = (v: unknown): Notice | null => (NOTICES.includes(v as Notice) ? (v as Notice) : null);

export function parseMode(v: unknown): MiniMode | null {
  if (!isRecord(v)) return null;
  if (v.mode === 'review') return { mode: 'review' };
  if (v.mode === 'lookupProblem') return isProblem(v.problem) ? { mode: 'lookupProblem', problem: v.problem, notice: asNotice(v.notice) } : null;
  if (v.mode === 'lookup' && typeof v.text === 'string' && v.text.length > 0) {
    const candidates = Array.isArray(v.candidates) ? v.candidates.filter((c): c is string => typeof c === 'string' && c.length <= MAX_TEXT * 2).slice(0, MAX_CANDIDATES) : [];
    return {
      mode: 'lookup', text: [...v.text].slice(0, MAX_TEXT).join(''), truncated: v.truncated === true, lang: isLang(v.lang) ? v.lang : null,
      candidates, notice: asNotice(v.notice),
    };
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
    // Rust relays it to the main window as MINI_REQUEST: this window may not emit events (capabilities/mini.json).
    send: (req) => invoke('mini_send', { request: req }),
    subscribe: (on) => { handlers.add(on); return () => { handlers.delete(on); }; },
  });
}
