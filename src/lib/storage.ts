import type { AppState } from './types';
import { normalizeState } from './defaults';
import { isTauri } from './env';

export { isTauri };

// Kept from before the app was renamed to kotoba: this key names the saved progress (and its backup and corrupt
// copies below), so changing it would make existing users lose their data.
const KEY = 'learn-japanese-state';
const BACKUP_KEY = `${KEY}.backup`;
const DEBOUNCE_MS = 400;

/**
 * Persistence: in the desktop app we use tauri-plugin-store (a JSON file in the
 * app data dir); in a plain browser (dev/preview) we fall back to localStorage.
 *
 * Safety rules:
 *  - A failed or corrupt load never lets the next save overwrite the old data: the raw value is copied to
 *    `<key>.corrupt-<timestamp>` and saving stays blocked until the user chooses (see store.tsx).
 *  - One rolling backup of the last good state is kept under `<key>.backup`.
 *  - The latest state is kept in memory, writes are serialized on one promise chain, and pending
 *    changes are flushed when the page is hidden, the window is closing, or the app quits from the tray.
 */

type StoreHandle = { get: <T>(k: string) => Promise<T | undefined>; set: (k: string, v: unknown) => Promise<void>; save: () => Promise<void> };
let storePromise: Promise<StoreHandle> | null = null;
function getStore(): Promise<StoreHandle> {
  storePromise ??= import('@tauri-apps/plugin-store')
    .then(({ load }) => load('progress.json', { autoSave: false, defaults: {} }) as Promise<StoreHandle>)
    .catch((e) => { storePromise = null; throw e; });
  return storePromise;
}

async function readRaw(key: string): Promise<unknown> {
  if (isTauri()) return (await getStore()).get(key);
  return localStorage.getItem(key);
}

async function writeRaw(key: string, value: unknown): Promise<void> {
  if (isTauri()) {
    const store = await getStore();
    await store.set(key, value);
    await store.save();
  } else {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  }
}

/** Raw values are JSON text in localStorage and objects in the Tauri store. */
function parseRaw(raw: unknown): unknown {
  if (typeof raw === 'string') return JSON.parse(raw);
  return raw;
}

export type LoadResult =
  | { ok: true; state: AppState }
  | { ok: false; message: string; backupKey: string | null };

export async function loadState(): Promise<LoadResult> {
  let raw: unknown;
  try {
    raw = await readRaw(KEY);
  } catch (e) {
    // Could not even read the storage: nothing to back up, but still block saving.
    return { ok: false, message: `Could not read saved progress: ${errMsg(e)}`, backupKey: null };
  }
  try {
    const state = normalizeState(raw === null || raw === undefined ? null : parseRaw(raw));
    if (raw !== null && raw !== undefined) await writeRaw(BACKUP_KEY, raw).catch((e) => console.error('Backup failed', e));
    return { ok: true, state };
  } catch (e) {
    const backupKey = `${KEY}.corrupt-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    let saved: string | null = backupKey;
    try { await writeRaw(backupKey, raw); } catch (be) { console.error('Could not back up corrupt save', be); saved = null; }
    return { ok: false, message: errMsg(e), backupKey: saved };
  }
}

/** The last good state (the one that was loaded at the previous launch), if any. */
export async function loadBackup(): Promise<AppState | null> {
  try {
    const raw = await readRaw(BACKUP_KEY);
    return raw === null || raw === undefined ? null : normalizeState(parseRaw(raw));
  } catch {
    return null;
  }
}

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ---- saving ------------------------------------------------------------------------------------

let latest: AppState | null = null;
let dirty = false;
let blocked = true; // blocked until the first load has been resolved
let timer: ReturnType<typeof setTimeout> | null = null;
let chain: Promise<void> = Promise.resolve();

/** While blocked, changes are kept in memory but never written (used after a failed load). */
export function setSaveBlocked(b: boolean): void {
  blocked = b;
  if (b && timer) { clearTimeout(timer); timer = null; }
  // Unblocking discards whatever was held back: the caller sets the state it wants saved right after.
  if (!b) { dirty = false; latest = null; }
}

export function saveState(state: AppState): void {
  latest = state;
  dirty = true;
  if (blocked) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushState(), DEBOUNCE_MS);
}

/** Write any pending change now. Writes run one after another, so an older one can never land last. */
export function flushState(): Promise<void> {
  if (timer) { clearTimeout(timer); timer = null; }
  if (blocked || !dirty || !latest) return chain;
  const snapshot = latest;
  dirty = false;
  chain = chain.then(() => writeRaw(KEY, snapshot)).catch((e) => {
    dirty = true; // keep it pending so the next flush retries
    console.error('Failed to save progress', e);
  });
  return chain;
}

/** Sent by Rust when Quit is chosen in the tray; it exits once `quit_ready` arrives (or after a time limit). */
const QUIT_EVENT = 'app:quit-requested';

/** Writes any pending change, waits for the write to finish, then lets the app exit. */
export async function saveThenQuit(quit: () => Promise<unknown>): Promise<void> {
  await flushState();
  await quit();
}

let handlersInstalled = false;
/** Flush on tab hide, page unload and (desktop) window close-requested / blur. Safe to call repeatedly. */
export function installFlushHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;
  const flush = () => { void flushState(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);
  if (isTauri()) {
    // The Rust side hides the window to the tray on close. A raw event listener (not onCloseRequested)
    // is used on purpose: onCloseRequested would destroy the window unless preventDefault() is called.
    import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
      const w = getCurrentWindow();
      void w.listen('tauri://close-requested', flush);
      void w.listen('tauri://blur', flush);
    }).catch((e) => console.error('Could not attach window handlers', e));
    Promise.all([import('@tauri-apps/api/event'), import('@tauri-apps/api/core')]).then(([{ listen }, { invoke }]) =>
      listen(QUIT_EVENT, () => {
        saveThenQuit(() => invoke('quit_ready')).catch((e) => console.error('Could not quit', e));
      }),
    ).catch((e) => console.error('Could not attach the quit handler', e));
  }
}
