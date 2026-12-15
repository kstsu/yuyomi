/**
 * Own decks in the progress backup file. Progress holds only the deck lists and schedules; the cards' text is in
 * one deck file per language (customDecks.ts). The backup adds a `deckFiles` section next to the progress:
 * `{ ja?: <deck file>, ko?: <deck file> }`, each in the same shape as the deck file on disk. Backups made before
 * this have no such section; restoring one leaves the deck files on this computer alone.
 */
import type { AppState, CustomDeck, LangId } from './types';
import { LANG_IDS } from './defaults';
import { type DeckContent, DECK_FILE_VERSION, normalizeDeckContent, serializeContent } from './customDecks';

export const DECK_FILES_KEY = 'deckFiles';

export type DeckFiles = Partial<Record<LangId, DeckContent>>;

const LANG_NAMES: Record<LangId, string> = { ja: 'Japanese', ko: 'Korean' };
const listed = (state: AppState, lang: LangId): readonly CustomDeck[] => state.progress[lang]?.decks ?? [];

/** The backup file's object: the progress, plus the cards of the decks that are listed in it. */
export function withDeckFiles(state: AppState, files: DeckFiles): AppState & { [DECK_FILES_KEY]?: Record<string, unknown> } {
  const out: Record<string, unknown> = {};
  for (const lang of LANG_IDS) {
    const content = files[lang];
    const decks = listed(state, lang);
    if (!content || !decks.length) continue;
    out[lang] = { version: DECK_FILE_VERSION, decks: Object.fromEntries(decks.map((d) => [d.id, content.decks[d.id] ?? []])) };
  }
  return Object.keys(out).length ? { ...state, [DECK_FILES_KEY]: out } : state;
}

export interface RestorableDecks {
  /** The JSON to write to each language's deck file. */
  files: Partial<Record<LangId, string>>;
  /** Languages whose deck section is in the backup but could not be used. */
  failed: LangId[];
}

/**
 * The deck section of a backup, checked like a deck file that is loaded: damaged cards are dropped, text is cut
 * to the limits, and only decks that the backup's own list names are kept. A bad section is reported in
 * `failed` and never throws, so the rest of the restore goes on. No section (an older backup) gives nothing.
 */
export function readDeckFiles(raw: unknown, state: AppState): RestorableDecks {
  const res: RestorableDecks = { files: {}, failed: [] };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || !(DECK_FILES_KEY in raw)) return res;
  const section = (raw as Record<string, unknown>)[DECK_FILES_KEY];
  if (section === undefined || section === null) return res;
  if (typeof section !== 'object' || Array.isArray(section)) return { files: {}, failed: [...LANG_IDS] };
  for (const lang of LANG_IDS) {
    if (!Object.hasOwn(section, lang)) continue;
    const parsed = normalizeDeckContent((section as Record<string, unknown>)[lang]);
    if (!parsed.ok) { res.failed.push(lang); continue; }
    const decks = listed(state, lang);
    if (decks.length) res.files[lang] = serializeContent(parsed.content, decks);
  }
  return res;
}

/** "Japanese and Korean" for a plain-English message. */
export const langList = (langs: readonly LangId[]): string => langs.map((l) => LANG_NAMES[l]).join(' and ');
