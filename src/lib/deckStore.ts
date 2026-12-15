/**
 * Loads and saves the text of the learner's own decks (one file per language, see customDecks.ts for the shape).
 *
 * - Nothing is read until a page asks (Decks, Flashcards or quick review with own decks turned on), and only the
 *   active language's decks are held, like the language data itself (languages/index.ts).
 * - Desktop: Rust commands read and write <app data>/decks/<lang>.json (src-tauri/src/deck_store.rs); the JSON
 *   travels as raw bytes. Browser (dev): localStorage.
 * - A file that cannot be read is never overwritten: saving is refused until the learner chooses to start over,
 *   which keeps the old file under another name.
 * - React reads the current state through useSyncExternalStore (subscribeDecks / decksSnapshot).
 */
import type { LangId } from './types';
import { isTauri } from './env';
import { type DeckContent, normalizeDeckContent } from './customDecks';

export type DeckLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface DecksSnapshot {
  lang: LangId | null;
  status: DeckLoadStatus;
  content: DeckContent | null;
  error: string | null;
}

const IDLE: DecksSnapshot = { lang: null, status: 'idle', content: null, error: null };
const LOCAL_KEY = (lang: LangId) => `kotoba-decks-${lang}`;

let snap: DecksSnapshot = IDLE;
let loading: Promise<void> | null = null;
let loadToken: object | null = null;
let writes: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function set(next: DecksSnapshot): void {
  snap = next;
  for (const l of listeners) l();
}

export function subscribeDecks(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const decksSnapshot = (): DecksSnapshot => snap;

/** The loaded decks of `lang`, or null when they are not loaded (yet, or because of an error). */
export const loadedDecks = (lang: LangId): DeckContent | null => (snap.lang === lang && snap.status === 'ready' ? snap.content : null);

async function readRaw(lang: LangId): Promise<unknown> {
  let text: string | null;
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = await invoke<ArrayBuffer>('decks_read', { lang });
    text = bytes.byteLength ? new TextDecoder().decode(bytes) : null;
  } else {
    text = localStorage.getItem(LOCAL_KEY(lang));
  }
  return text === null ? null : JSON.parse(text);
}

async function writeRaw(lang: LangId, json: string): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('decks_write', new TextEncoder().encode(json), { headers: { 'x-lang': lang } });
  } else {
    localStorage.setItem(LOCAL_KEY(lang), json);
  }
}

const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Starts loading `lang`'s decks unless they are loaded or loading. Another language's decks are released.
 * After an error it does nothing until retryDecks() (so a page re-render never hammers a broken file).
 */
export function ensureDecks(lang: LangId): Promise<void> {
  if (snap.lang === lang && snap.status !== 'idle') return loading ?? Promise.resolve();
  return startLoad(lang);
}

export function retryDecks(lang: LangId): Promise<void> {
  return startLoad(lang);
}

function startLoad(lang: LangId): Promise<void> {
  set({ lang, status: 'loading', content: null, error: null });
  const token = {};
  loadToken = token;
  loading = (async () => {
    let next: DecksSnapshot;
    try {
      const result = normalizeDeckContent(await readRaw(lang));
      next = result.ok ? { lang, status: 'ready', content: result.content, error: null } : { lang, status: 'error', content: null, error: result.message };
    } catch (e) {
      console.error('Could not load decks', e);
      next = { lang, status: 'error', content: null, error: e instanceof SyntaxError ? 'Your decks file could not be read.' : `Your decks could not be loaded: ${errText(e)}` };
    }
    // A newer load (another language, a retry) wins.
    if (loadToken === token) { loading = null; set(next); }
  })();
  return loading;
}

/**
 * Writes the deck file and, once it is on disk, makes `content` the loaded state. Throws (with a message for the
 * learner) if the decks of `lang` are not loaded and readable, or if the write fails; nothing changes then.
 */
export function saveDecks(lang: LangId, content: DeckContent, json: string): Promise<void> {
  const run = async () => {
    if (snap.lang !== lang || snap.status !== 'ready') throw new Error('Your decks are not loaded, so nothing was saved.');
    try {
      await writeRaw(lang, json);
    } catch (e) {
      console.error('Could not save decks', e);
      throw new Error(`Your decks could not be saved: ${errText(e)}`, { cause: e });
    }
    if (snap.lang === lang) set({ ...snap, content });
  };
  const p = writes.then(run, run);
  writes = p.catch(() => undefined);
  return p;
}

/**
 * The deck files of every language, for the backup. A language whose file cannot be read is left out and listed
 * in `failed`. Nothing stays in memory afterwards and the loaded state is not touched.
 */
export async function readAllDecks(langs: readonly LangId[]): Promise<{ files: Partial<Record<LangId, DeckContent>>; failed: LangId[] }> {
  const files: Partial<Record<LangId, DeckContent>> = {};
  const failed: LangId[] = [];
  for (const lang of langs) {
    try {
      const result = normalizeDeckContent(await readRaw(lang));
      if (result.ok) files[lang] = result.content; else failed.push(lang);
    } catch (e) {
      console.error('Could not read decks for the backup', e);
      failed.push(lang);
    }
  }
  return { files, failed };
}

/** Writes a deck file from a restored backup (an unreadable file is set aside first), then reloads it if that language is loaded. Throws if the write fails. */
export function restoreDeckFile(lang: LangId, json: string): Promise<void> {
  const run = async () => {
    // A file that cannot be read is never overwritten: keep it under another name first.
    const readable = await readRaw(lang).then((raw) => normalizeDeckContent(raw).ok, () => false);
    if (!readable) await setAside(lang);
    await writeRaw(lang, json);
    if (snap.lang === lang && snap.status !== 'idle') void startLoad(lang);
  };
  const p = writes.then(run, run);
  writes = p.catch(() => undefined);
  return p;
}

/** Keeps the unreadable file under another name and starts with no cards (the deck list in progress stays). */
export async function startOverDecks(lang: LangId): Promise<void> {
  await setAside(lang);
  await retryDecks(lang);
}

async function setAside(lang: LangId): Promise<void> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('decks_set_aside', { lang });
  } else {
    const old = localStorage.getItem(LOCAL_KEY(lang));
    if (old !== null) localStorage.setItem(`${LOCAL_KEY(lang)}.unreadable-${Date.now()}`, old);
    localStorage.removeItem(LOCAL_KEY(lang));
  }
}

/** For tests: forget everything loaded. */
export function resetDeckStoreForTests(): void {
  snap = IDLE;
  loading = null;
  loadToken = null;
  writes = Promise.resolve();
}
