/**
 * Which global hotkeys Windows refused, as the native side last reported (see desktop_configure). Settings shows
 * these next to the hotkey fields; the bridge in the main window keeps them current.
 */
import { useSyncExternalStore } from 'react';
import { isTauri } from '../lib/env';

/** null = registered (or turned off); otherwise a sentence for the user. */
export interface HotkeyReport { quickReview: string | null; lookup: string | null }

const NONE: HotkeyReport = { quickReview: null, lookup: null };
let report: HotkeyReport = NONE;
const listeners = new Set<() => void>();

const asMessage = (v: unknown): string | null => (typeof v === 'string' && v ? v.slice(0, 300) : null);

export function setHotkeyReport(raw: unknown): void {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const next = { quickReview: asMessage(r.quickReview), lookup: asMessage(r.lookup) };
  if (next.quickReview === report.quickReview && next.lookup === report.lookup) return;
  report = next;
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useHotkeyReport = (): HotkeyReport => useSyncExternalStore(subscribe, () => report, () => NONE);

/**
 * Turns the global hotkeys off while Settings records new keys, so pressing the current keys reaches the recorder
 * instead of opening quick review. Always resolves; a failure only means the hotkeys stay as they were.
 */
export async function pauseHotkeys(paused: boolean): Promise<void> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import('@tauri-apps/api/core');
    setHotkeyReport(await invoke('hotkeys_pause', { paused }));
  } catch (e) {
    console.error('Could not pause the hotkeys', e);
  }
}
