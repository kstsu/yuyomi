import type { AppState } from './types';
import { normalizeState } from './defaults';
import { isTauri } from './env';

const LEGACY_STATE_KEY = 'learn-japanese-state';
const BACKUP_KEY = `${LEGACY_STATE_KEY}.backup`;
const DEBOUNCE_MS = 400;

let otherEntries: Record<string, unknown> = {};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

async function invoke<T>(cmd: string, args?: Record<string, unknown> | Uint8Array, headers?: Record<string, string>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args, headers && { headers });
}

async function readEntries(backup: boolean): Promise<Record<string, unknown>> {
  const entries: unknown = JSON.parse(new TextDecoder().decode(await invoke<ArrayBuffer>('progress_read', { backup })));
  if (!isRecord(entries)) throw new SyntaxError('not a JSON object');
  return entries;
}

async function readState(): Promise<unknown> {
  if (!isTauri()) return JSON.parse(localStorage.getItem(LEGACY_STATE_KEY) ?? 'null');
  otherEntries = {};
  const { [LEGACY_STATE_KEY]: state, [BACKUP_KEY]: _backupFromOldVersions, ...rest } = await readEntries(false);
  otherEntries = rest;
  return state;
}

async function readBackup(): Promise<unknown> {
  if (!isTauri()) return JSON.parse(localStorage.getItem(BACKUP_KEY) ?? 'null');
  const state = (await readEntries(true))[LEGACY_STATE_KEY];
  return state ?? (await readEntries(false))[BACKUP_KEY];
}

async function writeState(state: unknown, backup = false): Promise<void> {
  if (!isTauri()) { localStorage.setItem(backup ? BACKUP_KEY : LEGACY_STATE_KEY, JSON.stringify(state)); return; }
  const json = JSON.stringify(backup ? { [LEGACY_STATE_KEY]: state } : { ...otherEntries, [LEGACY_STATE_KEY]: state });
  await invoke('progress_write', new TextEncoder().encode(json), backup ? { 'x-backup': '1' } : {});
}

async function copyUnreadable(): Promise<string> {
  if (isTauri()) return invoke<string>('progress_copy_unreadable');
  const name = `${LEGACY_STATE_KEY}.unreadable`;
  localStorage.setItem(name, localStorage.getItem(LEGACY_STATE_KEY) ?? '');
  return name;
}

export type LoadResult =
  | { ok: true; state: AppState }
  | { ok: false; message: string; copyName: string | null };

export async function loadState(): Promise<LoadResult> {
  let raw: unknown;
  try {
    raw = await readState();
  } catch (e) {
    if (e instanceof SyntaxError) return unreadable('The progress file is damaged.');
    return { ok: false, message: `Could not read saved progress: ${errMsg(e)}`, copyName: null };
  }
  try {
    const state = normalizeState(raw);
    if (raw !== null && raw !== undefined) await writeState(raw, true).catch((e) => console.error('Backup failed', e));
    return { ok: true, state };
  } catch (e) {
    return unreadable(errMsg(e));
  }
}

async function unreadable(message: string): Promise<LoadResult> {
  try {
    return { ok: false, message, copyName: await copyUnreadable() };
  } catch (e) {
    console.error('Could not copy the unreadable progress', e);
    return { ok: false, message, copyName: null };
  }
}

/** The last good state (the one that was loaded at the previous launch), if any. */
export async function loadBackup(): Promise<AppState | null> {
  try {
    const raw = await readBackup();
    return raw === null || raw === undefined ? null : normalizeState(raw);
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
  chain = chain.then(() => writeState(snapshot)).catch((e) => {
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
