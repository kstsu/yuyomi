import type { AppState } from './types';
import { normalizeState } from './defaults';

export const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const KEY = 'learn-japanese-state';

/**
 * Persistence: in the desktop app we use tauri-plugin-store (a JSON file in the
 * app data dir); in a plain browser (dev/preview) we fall back to localStorage.
 */
export async function loadState(): Promise<AppState> {
  if (isTauri()) {
    const { load } = await import('@tauri-apps/plugin-store');
    const store = await load('progress.json', { autoSave: false, defaults: {} });
    return normalizeState(await store.get(KEY));
  }
  const raw = localStorage.getItem(KEY);
  return normalizeState(raw ? JSON.parse(raw) : null);
}

let pending: ReturnType<typeof setTimeout> | null = null;
export function saveState(state: AppState): void {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => void persist(state), 400);
}

async function persist(state: AppState) {
  try {
    if (isTauri()) {
      const { load } = await import('@tauri-apps/plugin-store');
      const store = await load('progress.json', { autoSave: false, defaults: {} });
      await store.set(KEY, state);
      await store.save();
    } else {
      localStorage.setItem(KEY, JSON.stringify(state));
    }
  } catch (e) {
    console.error('Failed to save progress', e);
  }
}
