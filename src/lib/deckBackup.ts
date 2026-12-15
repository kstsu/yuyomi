/**
 * Own decks in the progress backup file. Progress holds only the deck lists and schedules; the cards' text is in
 * one deck file per language (customDecks.ts). The backup adds a `deckFiles` section next to the progress:
 * `{ ja?: <deck file>, ko?: <deck file> }`, each in the same shape as the deck file on disk. Backups made before
 * this have no such section; restoring one leaves the deck files on this computer alone.
 */
import type { AppState, CustomDeck, LangId } from './types';
import { LANG_IDS } from './defaults';
import { type DeckContent, DECK_FILE_VERSION, deckFileMissing, normalizeDeckContent, serializeContent, totals } from './customDecks';

export const DECK_FILES_KEY = 'deckFiles';

export type DeckFiles = Partial<Record<LangId, DeckContent>>;

const LANG_NAMES: Record<LangId, string> = { ja: 'Japanese', ko: 'Korean' };
const listed = (state: AppState, lang: LangId): readonly CustomDeck[] => state.progress[lang]?.decks ?? [];

/**
 * The backup file's object: the progress, plus the cards of the decks that are listed in it. A language whose
 * deck list says there are cards but whose file is missing or empty is left out and named in `missing`: writing
 * empty decks for it would hide the missing file from the guard in deckFileMissing (customDecks.ts) on restore.
 */
export function withDeckFiles(state: AppState, files: DeckFiles): { backup: AppState & { [DECK_FILES_KEY]?: Record<string, unknown> }; missing: LangId[] } {
  const out: Record<string, unknown> = {};
  const missing: LangId[] = [];
  for (const lang of LANG_IDS) {
    const content = files[lang];
    const decks = listed(state, lang);
    if (!content || !decks.length) continue;
    if (hollow(decks, content)) { missing.push(lang); continue; }
    out[lang] = { version: DECK_FILE_VERSION, decks: Object.fromEntries(decks.map((d) => [d.id, content.decks[d.id] ?? []])) };
  }
  return { backup: Object.keys(out).length ? { ...state, [DECK_FILES_KEY]: out } : state, missing };
}

export interface RestorableDecks {
  /** The JSON to write to each language's deck file. */
  files: Partial<Record<LangId, string>>;
  /** Languages whose deck section is in the backup but cannot be used. The whole import must stop then. */
  failed: LangId[];
}

/**
 * The deck section of a backup, checked like a deck file that is loaded: damaged cards are dropped, text is cut
 * to the limits, and only decks that the backup's own list names are kept (the rest is not even looked at, so it
 * cannot use up the limits). Never throws. A language whose section is unusable (newer version, not readable, or
 * empty while the list says there are cards) goes into `failed`; the caller refuses the import then, because
 * restoring progress next to an unusable deck file would let the app prune the schedules. No section (an older
 * backup) gives nothing.
 */
export function readDeckFiles(raw: unknown, state: AppState): RestorableDecks {
  const res: RestorableDecks = { files: {}, failed: [] };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw) || !(DECK_FILES_KEY in raw)) return res;
  const section = (raw as Record<string, unknown>)[DECK_FILES_KEY];
  if (section === undefined || section === null) return res;
  if (typeof section !== 'object' || Array.isArray(section)) return { files: {}, failed: [...LANG_IDS] };
  for (const lang of LANG_IDS) {
    if (!Object.hasOwn(section, lang)) continue;
    const decks = listed(state, lang);
    const parsed = normalizeDeckContent(onlyListed((section as Record<string, unknown>)[lang], decks));
    if (!parsed.ok || hollow(decks, parsed.content)) { res.failed.push(lang); continue; }
    if (decks.length) res.files[lang] = serializeContent(parsed.content, decks);
  }
  return res;
}

/**
 * True when the deck list says there are cards but the content holds none of them: a missing file, or one with
 * empty decks. Neither may be exported or restored (see deckFileMissing).
 */
const hollow = (decks: readonly CustomDeck[], content: DeckContent): boolean =>
  deckFileMissing(decks, content) || (decks.some((d) => d.size > 0) && totals(content, decks).cards === 0);

/** A deck file object with only the listed decks (other decks are never read further). Anything else passes on to be rejected. */
function onlyListed(file: unknown, decks: readonly CustomDeck[]): unknown {
  if (typeof file !== 'object' || file === null || Array.isArray(file)) return file;
  const all = (file as { decks?: unknown }).decks;
  if (typeof all !== 'object' || all === null || Array.isArray(all)) return file;
  const kept: Record<string, unknown> = {};
  for (const d of decks) if (Object.hasOwn(all, d.id)) kept[d.id] = (all as Record<string, unknown>)[d.id];
  return { ...file, decks: kept };
}

/** "Japanese and Korean" for a plain-English message. */
export const langList = (langs: readonly LangId[]): string => langs.map((l) => LANG_NAMES[l]).join(' and ');
