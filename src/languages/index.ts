import type { LangId } from '../lib/types';
import type { LanguageConfig } from './types';

/** What the shell needs to list a language without loading its data. */
export interface LanguageMeta { id: LangId; name: string; nativeName: string; available: boolean }

/**
 * Registry of supported languages. Add a new language by adding its metadata here and a loader below (see README).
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

const loaded = new Map<LangId, Promise<LanguageConfig>>();

/** Load (once) the full configuration of a language. */
export function loadLanguage(id: LangId): Promise<LanguageConfig> {
  let p = loaded.get(id);
  if (!p) {
    p = loaders[id]().catch((e) => { loaded.delete(id); throw e; }); // allow a retry after a failed chunk load
    loaded.set(id, p);
  }
  return p;
}
