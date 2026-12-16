/**
 * The protocol between the mini window (quick review, look up) and the main window.
 *
 * The main window's store is the only writer of progress. The mini window never loads or saves its own copy: it
 * sends requests through the mini_send command, which Rust relays to the "main" window as MINI_REQUEST, and the main
 * window answers on MINI_RESPONSE (emitted to "mini"), matching by `id`. Both sides validate what they receive; nothing here trusts the other window.
 *
 * The main window only answers once its saved progress and language data are loaded, so the mini window retries
 * `hello` until it gets an answer or gives up (see waitForMain).
 */
import type { LangId, Settings } from './types';
import { isCardId, isStudyCardId } from '../languages/cardIds';
import { isRecord } from './isRecord';

export const MINI_REQUEST = 'mini:request';
export const MINI_RESPONSE = 'mini:response';
/** Most cards one quick review holds: it is meant to take a minute, not replace the Flashcards page. */
export const MINI_REVIEW_LIMIT = 20;
const MAX_ID = 64;
const MAX_HAS = 20;

export type Grade = 1 | 2 | 3 | 4;
export type Intervals = Record<Grade, string>;

/** The settings the mini window needs to sound and speak like the app. */
export type MiniSettings = Pick<Settings, 'audioSource' | 'voices' | 'sounds' | 'soundVolume'>;

export interface MiniCard {
  id: string;
  front: string;
  frontLarge?: boolean;
  word: string;
  reading: string;
  meaning: string;
  speak: string;
  speakKey?: string;
  /** When the card is due (ISO time): sent back with a rating, so a rating for a card that has since moved on is refused. */
  due: string;
  intervals: Intervals;
}

export interface HelloData { lang: LangId; ttsLocale: string; settings: MiniSettings; due: MiniCard[]; dueTotal: number }
/** What look-up needs from the main window: the audio settings, without building the review queue. */
export type SettingsData = Pick<HelloData, 'lang' | 'ttsLocale' | 'settings'>;
/** `alreadySaved`: the card had already been rated (this request was a repeat), so nothing was changed. */
export interface RateData { intervals: Intervals; alreadySaved?: boolean }
/** `inStudy`: whether Flashcards will show the card at the chosen level (null: another language, not known here). */
export interface AddData { added: boolean; inStudy: boolean | null }
export interface HasData { ids: string[] }

/** Every request kind, once. The Rust relay's allow-list (REQUEST_KINDS in desktop/mini.rs) must list the same ones; a test compares them. */
export const MINI_REQUEST_KINDS = ['hello', 'settings', 'rate', 'add', 'has'] as const;
export type MiniRequestKind = (typeof MINI_REQUEST_KINDS)[number];

export type MiniRequest =
  | { id: string; kind: 'hello' }
  | { id: string; kind: 'settings' }
  | { id: string; kind: 'rate'; lang: LangId; cardId: string; due: string; grade: Grade }
  | { id: string; kind: 'add'; lang: LangId; cardId: string }
  | { id: string; kind: 'has'; lang: LangId; cardIds: string[] };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/** A request without its id (the requester adds one). */
export type MiniRequestBody = DistributiveOmit<MiniRequest, 'id'>;

export interface DataFor { hello: HelloData; settings: SettingsData; rate: RateData; add: AddData; has: HasData }

/** Fails to compile when a request kind is missing from MINI_REQUEST_KINDS, or the list has one the union lacks. */
export type KindsMatch = [MiniRequest['kind']] extends [MiniRequestKind] ? ([MiniRequestKind] extends [MiniRequest['kind']] ? true : false) : false;
const kindsMatch: KindsMatch extends true ? true : never = true;
void kindsMatch;

export type MiniResponse = { id: string; ok: true; data: unknown } | { id: string; ok: false; error: string };

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_ID;
const isLang = (v: unknown): v is LangId => v === 'ja' || v === 'ko';
const isGrade = (v: unknown): v is Grade => v === 1 || v === 2 || v === 3 || v === 4;

/** Validates a request from the mini window. Anything unexpected gives null (and is ignored). */
export function parseMiniRequest(raw: unknown): MiniRequest | null {
  if (!isRecord(raw) || !isId(raw.id)) return null;
  const id = raw.id;
  switch (raw.kind) {
    case 'hello':
      return { id, kind: 'hello' };
    case 'settings':
      return { id, kind: 'settings' };
    case 'rate':
      return isLang(raw.lang) && isStudyCardId(raw.lang, raw.cardId) && isStr(raw.due, 40) && isGrade(raw.grade) ? { id, kind: 'rate', lang: raw.lang, cardId: raw.cardId, due: raw.due, grade: raw.grade } : null;
    case 'add':
      return isLang(raw.lang) && isCardId(raw.lang, raw.cardId) ? { id, kind: 'add', lang: raw.lang, cardId: raw.cardId } : null;
    case 'has': {
      const lang = raw.lang;
      if (!isLang(lang) || !Array.isArray(raw.cardIds) || raw.cardIds.length > MAX_HAS) return null;
      return raw.cardIds.every((c) => isCardId(lang, c)) ? { id, kind: 'has', lang, cardIds: raw.cardIds as string[] } : null;
    }
    default:
      return null;
  }
}

/** Validates a response from the main window. */
export function parseMiniResponse(raw: unknown): MiniResponse | null {
  if (!isRecord(raw) || !isId(raw.id)) return null;
  if (raw.ok === true) return { id: raw.id, ok: true, data: raw.data };
  if (raw.ok === false && typeof raw.error === 'string') return { id: raw.id, ok: false, error: raw.error.slice(0, 300) };
  return null;
}

const isStr = (v: unknown, max = 300): v is string => typeof v === 'string' && v.length <= max;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
type AudioSource = MiniSettings['audioSource'];
const AUDIO_SOURCES: readonly AudioSource[] = ['auto', 'engine', 'system'];
/** Same ranges as normalizeSettings in defaults.ts (not imported: the mini window stays small). */
const MAX_VOICE = 9;
const MAX_VOLUME = 100;

function isMiniSettings(v: unknown): v is MiniSettings {
  return isRecord(v) && AUDIO_SOURCES.includes(v.audioSource as AudioSource) && typeof v.sounds === 'boolean'
    && typeof v.soundVolume === 'number' && v.soundVolume >= 0 && v.soundVolume <= MAX_VOLUME
    && isRecord(v.voices) && Object.entries(v.voices).every(([k, n]) => isLang(k) && isCount(n) && n <= MAX_VOICE);
}

const isIntervals = (v: unknown): v is Intervals => isRecord(v) && [1, 2, 3, 4].every((g) => isStr(v[g], 12));

function isMiniCard(v: unknown): v is MiniCard {
  return isRecord(v) && isId(v.id) && isStr(v.front) && isStr(v.word) && isStr(v.reading) && isStr(v.meaning, 600) && isStr(v.speak) && isStr(v.due, 40)
    && (v.speakKey === undefined || isStr(v.speakKey)) && (v.frontLarge === undefined || typeof v.frontLarge === 'boolean') && isIntervals(v.intervals);
}

type DataCheck = (d: Record<string, unknown>) => boolean;

/** One check per request kind; a kind without an entry does not compile. */
const DATA_CHECKS: { [K in MiniRequestKind]: DataCheck } = {
  settings: (d) => isLang(d.lang) && isStr(d.ttsLocale, 16) && isMiniSettings(d.settings),
  hello: (d) => isLang(d.lang) && isStr(d.ttsLocale, 16) && isMiniSettings(d.settings) && Array.isArray(d.due)
    && d.due.length <= MINI_REVIEW_LIMIT && d.due.every(isMiniCard) && isCount(d.dueTotal),
  rate: (d) => isIntervals(d.intervals) && (d.alreadySaved === undefined || typeof d.alreadySaved === 'boolean'),
  add: (d) => typeof d.added === 'boolean' && (d.inStudy === null || typeof d.inStudy === 'boolean'),
  has: (d) => Array.isArray(d.ids) && d.ids.every((x) => isId(x)),
};

/** Checks the `data` of a successful response against the shape its request kind expects. */
export function checkData<K extends keyof DataFor>(kind: K, data: unknown): DataFor[K] | null {
  return isRecord(data) && DATA_CHECKS[kind](data) ? (data as unknown as DataFor[K]) : null;
}

/** Thrown when the main window did not answer in time (not started yet, or busy). */
export class MainNotReady extends Error {
  constructor() { super('kotoba did not answer.'); this.name = 'MainNotReady'; }
}

/** How requests travel; the mini window plugs in Tauri events, tests plug in a fake. */
export interface Transport {
  send: (req: MiniRequest) => Promise<void>;
  /** Calls `on` for every response; returns an unsubscribe function. */
  subscribe: (on: (raw: unknown) => void) => () => void;
}

export interface Requester {
  request: <K extends MiniRequestBody['kind']>(body: Extract<MiniRequestBody, { kind: K }>, timeoutMs?: number) => Promise<DataFor[K]>;
  dispose: () => void;
}

let counter = 0;
const newId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `r${Date.now()}-${++counter}`);

/** Request/response over a transport, with a timeout per request. */
export function createRequester(transport: Transport, defaultTimeoutMs = 1500): Requester {
  const pending = new Map<string, { kind: keyof DataFor; resolve: (d: unknown) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  const unsubscribe = transport.subscribe((raw) => {
    const res = parseMiniResponse(raw);
    const p = res && pending.get(res.id);
    if (!res || !p) return;
    pending.delete(res.id);
    clearTimeout(p.timer);
    if (!res.ok) { p.reject(new Error(res.error)); return; }
    const data = checkData(p.kind, res.data);
    if (data) p.resolve(data);
    else p.reject(new Error('kotoba sent an answer this window does not understand.'));
  });
  return {
    request(body, timeoutMs = defaultTimeoutMs) {
      const id = newId();
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { pending.delete(id); reject(new MainNotReady()); }, timeoutMs);
        pending.set(id, { kind: body.kind, resolve: resolve as (d: unknown) => void, reject, timer });
        transport.send({ ...body, id } as MiniRequest).catch((e: unknown) => {
          pending.delete(id);
          clearTimeout(timer);
          reject(e instanceof Error ? e : new Error(String(e)));
        });
      });
    },
    dispose() {
      unsubscribe();
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new MainNotReady()); }
      pending.clear();
    },
  };
}

/**
 * Says hello until the main window answers: it may still be starting (e.g. right after signing in to Windows).
 * Gives up with MainNotReady after `totalMs`.
 */
export const waitForMain = (r: Requester, totalMs = 12_000, attemptMs = 1500): Promise<HelloData> => askUntilAnswered(r, 'hello', totalMs, attemptMs);

/** Like waitForMain, for look-up: asks only for the settings, so the main window builds no review queue. */
export const waitForSettings = (r: Requester, totalMs = 12_000, attemptMs = 1500): Promise<SettingsData> => askUntilAnswered(r, 'settings', totalMs, attemptMs);

async function askUntilAnswered<K extends 'hello' | 'settings'>(r: Requester, kind: K, totalMs: number, attemptMs: number): Promise<DataFor[K]> {
  const start = Date.now();
  for (;;) {
    try {
      return await r.request({ kind } as Extract<MiniRequestBody, { kind: K }>, attemptMs);
    } catch (e) {
      if (!(e instanceof MainNotReady) || Date.now() - start + attemptMs > totalMs) throw e;
    }
  }
}

/** A rating takes longer than a hello: the main window may be waking from the tray and saving to disk. */
export const RATE_TIMEOUT_MS = 8000;

/**
 * Sends a rating and says whether it ended up saved. It never answers "not saved" on a silence alone: after a
 * timeout it asks for the due cards again (the main window may have saved the rating after the timeout) and the
 * card is saved when it has left the list or moved to another due time. Sending the rating again is safe either
 * way, because the main window refuses a rating whose `due` is out of date.
 * Throws MainNotReady when the main window is still silent (unknown whether it was saved), or the main window's error.
 */
export async function rateCard(r: Requester, lang: LangId, card: MiniCard, grade: Grade): Promise<'saved' | 'not-saved'> {
  try {
    await r.request({ kind: 'rate', lang, cardId: card.id, due: card.due, grade }, RATE_TIMEOUT_MS);
    return 'saved';
  } catch (e) {
    if (!(e instanceof MainNotReady)) throw e;
  }
  const hello = await waitForMain(r, 6000, 1500);
  return hello.due.some((c) => c.id === card.id && c.due === card.due) ? 'not-saved' : 'saved';
}
