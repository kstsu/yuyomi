import type { LangId, Vocab } from '../../lib/types';
import type { ConjugationEngine } from './types';

/**
 * Loads a language's conjugation engine on first use (its code and word lists are only fetched when the drill
 * page opens) and keeps it for the session. A failed load is forgotten so "Try again" can retry it.
 */

const LOADERS: Record<LangId, (vocab: readonly Vocab[]) => Promise<ConjugationEngine>> = {
  ja: (vocab) => import('../../languages/ja/conjugation/engine').then((m) => m.buildJaEngine(vocab)),
  ko: (vocab) => import('../../languages/ko/conjugation/engine').then((m) => m.buildKoEngine(vocab)),
};

const cache = new Map<LangId, Promise<ConjugationEngine>>();

export function loadEngine(lang: LangId, vocab: readonly Vocab[]): Promise<ConjugationEngine> {
  const cached = cache.get(lang);
  if (cached) return cached;
  const loading = LOADERS[lang](vocab);
  cache.set(lang, loading);
  loading.catch(() => cache.delete(lang));
  return loading;
}
