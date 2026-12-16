/**
 * Whether a card is one of the built-in cards of a language that is not active in the main window, read from the
 * same word and kanji lists look-up uses (src/mini/LookupView.tsx). The lists are fetched as plain files and
 * parsed for each check, so nothing stays in memory afterwards (an import would keep them until the window reloads).
 */
import type { LangId } from '../lib/types';
import { kanjiCardId, vocabCardId } from '../languages/cardIds';
import jaVocabUrl from '../data/ja/vocab.json?url';
import jaKanjiUrl from '../data/ja/kanji.json?url';
import koVocabUrl from '../data/ko/vocab.json?url';

interface ListUrls { vocab: string; kanji?: string }

const URLS: Record<LangId, ListUrls> = {
  ja: { vocab: jaVocabUrl, kanji: jaKanjiUrl },
  ko: { vocab: koVocabUrl },
};

export type FetchJson = (url: string) => Promise<unknown>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** True when `vocab` has a word with this card id, or `kanji` a kanji with it. Unexpected entries never match. */
export function listsHave(vocab: unknown, kanji: unknown, id: string): boolean {
  const words = Array.isArray(vocab) ? vocab : [];
  const chars = Array.isArray(kanji) ? kanji : [];
  return words.some((v) => isRecord(v) && typeof v.id === 'string' && vocabCardId({ id: v.id }) === id)
    || chars.some((k) => isRecord(k) && typeof k.k === 'string' && kanjiCardId({ k: k.k }) === id);
}

const fetchJson: FetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json() as Promise<unknown>;
};

/** Fetches the language's lists, checks one id and keeps nothing. Rejects when a list cannot be read. */
export async function hasBuiltInCard(lang: LangId, id: string, load: FetchJson = fetchJson): Promise<boolean> {
  const urls = URLS[lang];
  const [vocab, kanji] = await Promise.all([load(urls.vocab), urls.kanji ? load(urls.kanji) : Promise.resolve([])]);
  return listsHave(vocab, kanji, id);
}
