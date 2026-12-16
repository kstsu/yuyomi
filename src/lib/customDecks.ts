/**
 * The learner's own decks: limits, validation of saved data, the changes the Decks page makes, and how own cards
 * join the flashcard queue. Pure functions only; reading and writing the deck file is in deckStore.ts.
 *
 * Where things are stored (see also types.ts):
 * - progress[lang].decks: the deck list (id, name, on/off, card count). Small, in the main save file.
 * - progress[lang].cards["c:<deck>:<card>"]: FSRS state of own cards that were studied, like built-in cards.
 * - <app data>/decks/<lang>.json: the cards' text, `{ version: 1, decks: { <deck id>: CustomCard[] } }`.
 *   Loaded only when a page needs it, written only when a deck changes.
 */
import type { CustomDeck, LangProgress, Level, StoredCard } from './types';
import type { CardView, Deck } from '../languages/types';
import { customCardId, hasCustomPrefix, isCustomCardId, isIdPart, newIdPart, parseCustomCardId } from './customIds';

/** Limits per language. They keep RAM and the deck file small on low-spec PCs (worst case a few MB). */
export const DECK_LIMITS = {
  decks: 50,
  /** Own cards across all decks of one language. Same as Limits::DEFAULT.max_cards in src-tauri/src/anki.rs. */
  cards: 10_000,
  /** Characters of card text across all decks of one language. */
  text: 2_000_000,
  name: 60,
  /** Same as FRONT_MAX / BACK_MAX in src-tauri/src/anki.rs. */
  front: 200,
  back: 500,
  reading: 200,
  notes: 500,
} as const;

export const DECK_FILE_VERSION = 1;

export interface CustomCard {
  /** 8 lowercase letters or digits, unique in its deck. */
  id: string;
  front: string;
  back: string;
  reading?: string;
  notes?: string;
}

/** The cards' text of one language, by deck id. Treated as immutable: every change makes a new object. */
export interface DeckContent {
  decks: Record<string, CustomCard[]>;
}

/** What the learner types or imports for one card. */
export interface CardInput {
  front: string;
  back: string;
  reading?: string;
  notes?: string;
}

export const emptyContent = (): DeckContent => ({ decks: {} });

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// ---- text fields -------------------------------------------------------------------------------

/** Line breaks unified, other control characters removed, trimmed, cut to `max` (never inside a surrogate pair). */
export function cleanText(v: unknown, max: number): { text: string; cut: boolean } {
  if (typeof v !== 'string') return { text: '', cut: false };
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (s.length <= max) return { text: s, cut: false };
  let cut = s.slice(0, max);
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1);
  return { text: cut.trimEnd(), cut: true };
}

/** A deck name: one line, spaces collapsed. */
export function cleanName(v: unknown): string {
  return cleanText(typeof v === 'string' ? v.replace(/\s+/g, ' ') : v, DECK_LIMITS.name).text;
}

const charCount = (c: CardInput): number => c.front.length + c.back.length + (c.reading?.length ?? 0) + (c.notes?.length ?? 0);

/** A card from input, cleaned and cut to the limits. Null when the front or back is empty. */
export function toCard(input: CardInput, id: string): { card: CustomCard; cut: boolean } | null {
  const front = cleanText(input.front, DECK_LIMITS.front);
  const back = cleanText(input.back, DECK_LIMITS.back);
  if (!front.text || !back.text) return null;
  const reading = cleanText(input.reading, DECK_LIMITS.reading);
  const notes = cleanText(input.notes, DECK_LIMITS.notes);
  const card: CustomCard = { id, front: front.text, back: back.text };
  if (reading.text) card.reading = reading.text;
  if (notes.text) card.notes = notes.text;
  return { card, cut: front.cut || back.cut || reading.cut || notes.cut };
}

// ---- validation of saved data ------------------------------------------------------------------

/** The deck list from a save file: damaged entries are dropped, duplicates and extras beyond the limit too. */
export function normalizeCustomDecks(raw: unknown): CustomDeck[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomDeck[] = [];
  const seen = new Set<string>();
  for (const d of raw) {
    if (out.length >= DECK_LIMITS.decks) break;
    if (!isRecord(d) || !isIdPart(d.id) || seen.has(d.id)) continue;
    const name = cleanName(d.name);
    if (!name) continue;
    const size = typeof d.size === 'number' && Number.isFinite(d.size) ? Math.min(DECK_LIMITS.cards, Math.max(0, Math.round(d.size))) : 0;
    seen.add(d.id);
    out.push({ id: d.id, name, enabled: typeof d.enabled === 'boolean' ? d.enabled : true, size });
  }
  return out;
}

/** Whether a saved schedule may be kept: built-in ids always; own cards only with a valid id of a listed deck. */
export function keepSchedule(id: string, deckIds: ReadonlySet<string>): boolean {
  if (!hasCustomPrefix(id)) return true;
  const parsed = parseCustomCardId(id);
  return !!parsed && deckIds.has(parsed.deck);
}

export type ContentResult = { ok: true; content: DeckContent } | { ok: false; message: string };

/**
 * The deck file, validated: damaged cards are dropped and over-long text is cut, so a hand-edited or partly
 * damaged file still opens. A file that is not ours at all, or from a newer app version, is an error (and is
 * left untouched on disk).
 */
export function normalizeDeckContent(raw: unknown): ContentResult {
  if (raw === null || raw === undefined) return { ok: true, content: emptyContent() };
  if (!isRecord(raw)) return { ok: false, message: 'Your decks file could not be read.' };
  if (typeof raw.version === 'number' && raw.version > DECK_FILE_VERSION) {
    return { ok: false, message: 'Your decks were saved by a newer version of kotoba. Update the app to open them.' };
  }
  const content = emptyContent();
  let cards = 0;
  let text = 0;
  for (const [deckId, list] of Object.entries(isRecord(raw.decks) ? raw.decks : {})) {
    if (!isIdPart(deckId) || !Array.isArray(list)) continue;
    const out: CustomCard[] = [];
    const seen = new Set<string>();
    for (const c of list) {
      if (cards >= DECK_LIMITS.cards) break;
      if (!isRecord(c) || !isIdPart(c.id) || seen.has(c.id)) continue;
      const made = toCard(c as unknown as CardInput, c.id);
      if (!made || text + charCount(made.card) > DECK_LIMITS.text) continue;
      seen.add(c.id);
      out.push(made.card);
      cards++;
      text += charCount(made.card);
    }
    content.decks[deckId] = out;
  }
  return { ok: true, content };
}

/** The deck file's JSON, holding only the decks that are still listed. */
export function serializeContent(content: DeckContent, decks: readonly CustomDeck[]): string {
  const kept: Record<string, CustomCard[]> = {};
  for (const d of decks) kept[d.id] = content.decks[d.id] ?? [];
  return JSON.stringify({ version: DECK_FILE_VERSION, decks: kept });
}

// ---- totals ------------------------------------------------------------------------------------

export function totals(content: DeckContent, decks: readonly CustomDeck[]): { cards: number; text: number } {
  let cards = 0;
  let text = 0;
  for (const d of decks) {
    for (const c of content.decks[d.id] ?? []) { cards++; text += charCount(c); }
  }
  return { cards, text };
}

// ---- changes -----------------------------------------------------------------------------------

/**
 * One change to the learner's decks: the new deck file content, the new deck list, and schedules to forget
 * (of a deleted deck or deleted cards). The deck file is written first; the rest goes into progress after.
 */
export interface DeckChange {
  content: DeckContent;
  decks: CustomDeck[];
  forgetDeck?: string;
  forgetCards?: string[];
}

export type ChangeResult<T = object> = ({ ok: true; change: DeckChange } & T) | { ok: false; message: string };

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message });

const withDeck = (content: DeckContent, deckId: string, cards: CustomCard[]): DeckContent => ({ decks: { ...content.decks, [deckId]: cards } });
const resized = (decks: readonly CustomDeck[], deckId: string, size: number): CustomDeck[] => decks.map((d) => (d.id === deckId ? { ...d, size } : d));

export function nameProblem(name: string, decks: readonly CustomDeck[], exceptId?: string): string | null {
  if (!name) return 'Give the deck a name.';
  const lower = name.toLocaleLowerCase();
  if (decks.some((d) => d.id !== exceptId && d.name.toLocaleLowerCase() === lower)) return 'You already have a deck with this name.';
  return null;
}

export function createDeck(content: DeckContent, decks: readonly CustomDeck[], rawName: string, random?: (n: number) => Uint8Array): ChangeResult<{ deck: CustomDeck }> {
  if (decks.length >= DECK_LIMITS.decks) return fail(`You have ${DECK_LIMITS.decks} decks, the most kotoba keeps. Delete one to make a new deck.`);
  const name = cleanName(rawName);
  const problem = nameProblem(name, decks);
  if (problem) return fail(problem);
  const id = newIdPart((x) => decks.some((d) => d.id === x) || x in content.decks, random);
  const deck: CustomDeck = { id, name, enabled: true, size: 0 };
  return { ok: true, deck, change: { content: withDeck(content, id, []), decks: [...decks, deck] } };
}

export function renameDeck(content: DeckContent, decks: readonly CustomDeck[], deckId: string, rawName: string): ChangeResult {
  const name = cleanName(rawName);
  const problem = nameProblem(name, decks, deckId);
  if (problem) return fail(problem);
  return { ok: true, change: { content, decks: decks.map((d) => (d.id === deckId ? { ...d, name } : d)) } };
}

/** Turning a deck on or off only changes the list (no deck file write is needed, but it is harmless). */
export function setDeckEnabled(decks: readonly CustomDeck[], deckId: string, enabled: boolean): CustomDeck[] {
  return decks.map((d) => (d.id === deckId ? { ...d, enabled } : d));
}

export function deleteDeck(content: DeckContent, decks: readonly CustomDeck[], deckId: string): DeckChange {
  const rest = { ...content.decks };
  delete rest[deckId];
  return { content: { decks: rest }, decks: decks.filter((d) => d.id !== deckId), forgetDeck: deckId };
}

function roomProblem(content: DeckContent, decks: readonly CustomDeck[], extraCards: number, extraText: number): string | null {
  const t = totals(content, decks);
  if (t.cards + extraCards > DECK_LIMITS.cards) return `Your decks hold ${DECK_LIMITS.cards.toLocaleString('en-US')} cards, the most kotoba keeps for one language. Delete some cards to add more.`;
  if (t.text + extraText > DECK_LIMITS.text) return 'Your decks are full: they hold as much text as kotoba keeps for one language. Delete some cards to add more.';
  return null;
}

export function addCard(content: DeckContent, decks: readonly CustomDeck[], deckId: string, input: CardInput, random?: (n: number) => Uint8Array): ChangeResult<{ card: CustomCard }> {
  const list = content.decks[deckId] ?? [];
  const id = newIdPart((x) => list.some((c) => c.id === x), random);
  const made = toCard(input, id);
  if (!made) return fail('A card needs a front and a back.');
  const problem = roomProblem(content, decks, 1, charCount(made.card));
  if (problem) return fail(problem);
  const cards = [...list, made.card];
  return { ok: true, card: made.card, change: { content: withDeck(content, deckId, cards), decks: resized(decks, deckId, cards.length) } };
}

export function updateCard(content: DeckContent, decks: readonly CustomDeck[], deckId: string, cardId: string, input: CardInput): ChangeResult<{ card: CustomCard }> {
  const list = content.decks[deckId] ?? [];
  const old = list.find((c) => c.id === cardId);
  if (!old) return fail('This card no longer exists.');
  const made = toCard(input, cardId);
  if (!made) return fail('A card needs a front and a back.');
  const problem = roomProblem(content, decks, 0, charCount(made.card) - charCount(old));
  if (problem) return fail(problem);
  return { ok: true, card: made.card, change: { content: withDeck(content, deckId, list.map((c) => (c.id === cardId ? made.card : c))), decks: [...decks] } };
}

export function deleteCards(content: DeckContent, decks: readonly CustomDeck[], deckId: string, cardIds: readonly string[]): DeckChange {
  const gone = new Set(cardIds);
  const cards = (content.decks[deckId] ?? []).filter((c) => !gone.has(c.id));
  return { content: withDeck(content, deckId, cards), decks: resized(decks, deckId, cards.length), forgetCards: cardIds.map((c) => customCardId(deckId, c)) };
}

export interface ImportSummary {
  added: number;
  /** Already in the deck with the same front and back. */
  duplicates: number;
  /** Did not fit under the limits. */
  overLimit: number;
}

/** Adds imported cards to a deck: same front and back as a card already there is skipped; stops at the limits. */
export function importCards(content: DeckContent, decks: readonly CustomDeck[], deckId: string, inputs: readonly CardInput[], random?: (n: number) => Uint8Array): ChangeResult<{ summary: ImportSummary }> {
  const list = [...(content.decks[deckId] ?? [])];
  const taken = new Set(list.map((c) => c.id));
  const key = (c: { front: string; back: string }) => `${c.front}\u0000${c.back}`;
  const known = new Set(list.map(key));
  const t = totals(content, decks);
  let cards = t.cards;
  let text = t.text;
  const summary: ImportSummary = { added: 0, duplicates: 0, overLimit: 0 };
  for (const input of inputs) {
    const id = newIdPart((x) => taken.has(x), random);
    const made = toCard(input, id);
    if (!made) continue;
    if (known.has(key(made.card))) { summary.duplicates++; continue; }
    const size = charCount(made.card);
    if (cards + 1 > DECK_LIMITS.cards || text + size > DECK_LIMITS.text) { summary.overLimit++; continue; }
    taken.add(id);
    known.add(key(made.card));
    list.push(made.card);
    cards++;
    text += size;
    summary.added++;
  }
  return { ok: true, summary, change: { content: withDeck(content, deckId, list), decks: resized(decks, deckId, list.length) } };
}

/** Schedules (FSRS state) without the ones a change forgets. Returns the same object when nothing goes. */
export function forgetSchedules(cards: Record<string, StoredCard>, change: Pick<DeckChange, 'forgetDeck' | 'forgetCards'>): Record<string, StoredCard> {
  const ids = new Set(change.forgetCards ?? []);
  const prefix = change.forgetDeck ? customCardId(change.forgetDeck, '') : null;
  if (!ids.size && !prefix) return cards;
  let removed = false;
  const out: Record<string, StoredCard> = {};
  for (const [id, c] of Object.entries(cards)) {
    if (ids.has(id) || (prefix && id.startsWith(prefix))) { removed = true; continue; }
    out[id] = c;
  }
  return removed ? out : cards;
}

/** Progress after a change was saved to the deck file: the new deck list (none: the field goes) and fewer schedules. */
export function applyDeckChange(p: LangProgress, change: Pick<DeckChange, 'decks' | 'forgetDeck' | 'forgetCards'>): LangProgress {
  const next: LangProgress = { ...p, cards: forgetSchedules(p.cards, change) };
  if (change.decks.length) next.decks = change.decks;
  else delete next.decks;
  return next;
}

/** Progress without the own deck list and without any schedule of an own card (the "Forget my own decks" action). */
export function forgetAllDecks(p: LangProgress): LangProgress {
  const cards: Record<string, StoredCard> = {};
  for (const [id, c] of Object.entries(p.cards)) if (!hasCustomPrefix(id)) cards[id] = c;
  const next: LangProgress = { ...p, cards };
  delete next.decks;
  return next;
}

/**
 * True when the deck list says there are cards but the loaded file holds no decks at all: the file is missing or
 * empty (deleted, a crash, a restored backup on another PC). Nothing may be pruned then, or every schedule of the
 * learner's own cards would be lost. A list with only empty decks (or none) is fine.
 */
export function deckFileMissing(decks: readonly CustomDeck[] | undefined, content: DeckContent): boolean {
  return Object.keys(content.decks).length === 0 && (decks ?? []).some((d) => d.size > 0);
}

/** The message shown when the deck file is missing (see deckFileMissing). */
export const DECK_FILE_MISSING_MESSAGE = 'Your deck file is missing or empty. Your study progress is kept. Put the file back, then try again.';

/**
 * After the deck file loads: card counts in the list that disagree with the file are fixed, and schedules of
 * cards that are no longer in the file are dropped (left behind if the app stopped between two writes).
 * Null when everything already matches.
 */
export function reconcile(decks: readonly CustomDeck[] | undefined, content: DeckContent, cards: Record<string, StoredCard>): { decks: CustomDeck[]; cards: Record<string, StoredCard> } | null {
  if (deckFileMissing(decks, content)) return null;
  const list = decks ?? [];
  const ids = new Set(list.map((d) => d.id));
  let changed = false;
  const nextDecks = list.map((d) => {
    const size = content.decks[d.id]?.length ?? 0;
    if (size === d.size) return d;
    changed = true;
    return { ...d, size };
  });
  const present = new Set<string>();
  for (const d of list) for (const c of content.decks[d.id] ?? []) present.add(customCardId(d.id, c.id));
  const orphans = Object.keys(cards).filter((id) => hasCustomPrefix(id) && (!present.has(id) || !ids.has(parseCustomCardId(id)?.deck ?? '')));
  if (!changed && !orphans.length) return null;
  return { decks: nextDecks, cards: forgetSchedules(cards, { forgetCards: orphans }) };
}

// ---- studying ----------------------------------------------------------------------------------

/** The Flashcards deck id of an own deck (values of the deck picker). */
export const studyDeckId = (deckId: string): string => `custom:${deckId}`;

/**
 * Which card ids Flashcards can ask: cards of the built-in decks at this level, and cards of own decks that are on
 * (`ownDecks`). Cards of decks that are off, or above the level, are left out. Quick review, the desktop nudges
 * and the forecast all use it, so their counts match the queue.
 */
export function studiedCards(decks: readonly Deck[], level: Level, ownDecks: ReadonlySet<string>): (id: string) => boolean {
  const inDeck = new Set(decks.flatMap((d) => d.cardIds(level)));
  return (id) => inDeck.has(id) || ownDecks.has(parseCustomCardId(id)?.deck ?? '');
}

export const enabledDeckIds = (decks: readonly CustomDeck[] | undefined): Set<string> => new Set((decks ?? []).filter((d) => d.enabled).map((d) => d.id));

/** Own decks that are on, as Flashcards decks (the level does not apply to them). */
export function customStudyDecks(decks: readonly CustomDeck[] | undefined, content: DeckContent): Deck[] {
  return (decks ?? []).filter((d) => d.enabled).map((d) => ({
    id: studyDeckId(d.id),
    label: d.name,
    cardIds: () => (content.decks[d.id] ?? []).map((c) => customCardId(d.id, c.id)),
  }));
}

const indexCache = new WeakMap<DeckContent, Map<string, CustomCard>>();

function cardIndex(content: DeckContent): Map<string, CustomCard> {
  let idx = indexCache.get(content);
  if (!idx) {
    idx = new Map();
    for (const [deckId, list] of Object.entries(content.decks)) for (const c of list) idx.set(customCardId(deckId, c.id), c);
    indexCache.set(content, idx);
  }
  return idx;
}

export function findCustomCard(content: DeckContent, id: string): CustomCard | null {
  return cardIndex(content).get(id) ?? null;
}

/** How an own card is shown and rated (flashcards, quick review, mistakes notebook). */
export function customCardView(content: DeckContent, id: string): CardView | null {
  const c = findCustomCard(content, id);
  if (!c) return null;
  const view: CardView = { front: c.front, word: c.front, reading: c.reading ?? '', meaning: c.back, speak: c.reading ?? c.front, speakKey: c.front, plain: true };
  if (c.notes) view.notes = c.notes;
  return view;
}

/** What studying draws from: decks for the queue and how to show any card id. */
export interface StudySource {
  decks: Deck[];
  cardView: (id: string) => CardView | null;
}

/** Built-in decks plus the learner's own decks that are on, once their file is loaded (`content`). */
export function studySource(builtIn: Deck[], builtInView: (id: string) => CardView | null, decks: readonly CustomDeck[] | undefined, content: DeckContent | null): StudySource {
  if (!content) return { decks: builtIn, cardView: builtInView };
  return {
    decks: [...builtIn, ...customStudyDecks(decks, content)],
    cardView: (id) => (isCustomCardId(id) ? customCardView(content, id) : builtInView(id)),
  };
}

/**
 * Own cards to do today, counted from the deck list and the schedules alone (Today and the desktop nudges count
 * them without loading the deck file). `due`: studied cards of decks that are on, now due. `fresh`: their cards
 * never studied.
 */
export function customTodo(decks: readonly CustomDeck[] | undefined, cards: Record<string, StoredCard>, now: Date = new Date()): { due: number; fresh: number } {
  const on = enabledDeckIds(decks);
  if (!on.size) return { due: 0, fresh: 0 };
  const studied = new Map<string, number>();
  let due = 0;
  const t = now.getTime();
  for (const [id, c] of Object.entries(cards)) {
    const deck = parseCustomCardId(id)?.deck;
    if (!deck || !on.has(deck)) continue;
    studied.set(deck, (studied.get(deck) ?? 0) + 1);
    if (Date.parse(c.due) <= t) due++;
  }
  let fresh = 0;
  for (const d of decks ?? []) if (on.has(d.id)) fresh += Math.max(0, d.size - (studied.get(d.id) ?? 0));
  return { due, fresh };
}
