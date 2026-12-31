import type { LangId, NativeRecording } from '../lib/types';
import type { LanguageConfig } from './types';

/** What the shell needs to list a language without loading its data. */
export interface LanguageMeta { id: LangId; name: string; nativeName: string; available: boolean }

/**
 * Registry of supported languages. Add a new language by adding its metadata here and a loader below (see CONTRIBUTING.md).
 * The metadata is tiny and always loaded; the full config (vocabulary, kanji, strokes, grammar, audio index) is
 * imported on demand, so only the language in use is downloaded and parsed.
 */
export const LANGUAGES: LanguageMeta[] = [
  { id: 'ja', name: 'Japanese', nativeName: '日本語', available: true },
  { id: 'ko', name: 'Korean', nativeName: '한국어', available: true },
];

const loaders: Record<LangId, () => Promise<LanguageConfig>> = {
  ja: () => import('./ja').then((m) => m.japanese),
  ko: () => import('./ko').then((m) => m.korean),
};

/**
 * Only the most recently requested language is kept. Switching drops the reference to the other one, so its
 * vocabulary, grammar and audio index can be garbage collected instead of both languages living in memory.
 */
let current: { id: LangId; promise: Promise<LanguageConfig> } | null = null;

/** Load (once) the full configuration of a language; loading another language releases the previous one. */
export function loadLanguage(id: LangId): Promise<LanguageConfig> {
  if (current?.id === id) return current.promise;
  const promise: Promise<LanguageConfig> = loaders[id]().catch((e) => {
    if (current?.promise === promise) current = null; // allow a retry after a failed chunk load
    throw e;
  });
  current = { id, promise };
  return promise;
}

/** Which language's data is currently held (for tests). */
export function loadedLanguage(): LangId | null { return current?.id ?? null; }

/** Native-speaker recordings keyed by written form (word or sentence). */
export type NativeIndex = Record<string, NativeRecording[]>;

const audioLoaders: Record<LangId, () => Promise<NativeIndex>> = {
  ja: () => import('../data/ja/audio.json').then((m) => m.default as NativeIndex),
  ko: () => import('../data/ko/audio.json').then((m) => m.default as NativeIndex),
};

/**
 * The recording index (hundreds of kB of JSON) is only needed when something is spoken or the Audio settings are
 * open, so it is fetched on first use, and only the active language's is held.
 */
let audio: { id: LangId; promise: Promise<NativeIndex> } | null = null;

export function loadNativeAudio(id: LangId): Promise<NativeIndex> {
  if (audio?.id === id) return audio.promise;
  const promise: Promise<NativeIndex> = audioLoaders[id]().catch((e) => {
    if (audio?.promise === promise) audio = null;
    throw e;
  });
  audio = { id, promise };
  return promise;
}

/** Which language's recording index is held (for tests). */
export function loadedNativeAudio(): LangId | null { return audio?.id ?? null; }
