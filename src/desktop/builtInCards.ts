/**
 * The built-in card ids of a language that is not active in the main window, read from the same word and kanji
 * lists look-up uses (src/mini/LookupView.tsx). Only an add from look-up for that language loads them.
 */
import type { Kanji, LangId, Vocab } from '../lib/types';
import { kanjiCardId, vocabCardId } from '../languages/cardIds';

export interface CardSet { lang: LangId; has: (id: string) => boolean }

const lists: Record<LangId, () => Promise<{ vocab: Vocab[]; kanji: Kanji[] }>> = {
  ja: () => Promise.all([import('../data/ja/vocab.json'), import('../data/ja/kanji.json')])
    .then(([v, k]) => ({ vocab: v.default as Vocab[], kanji: k.default as Kanji[] })),
  ko: () => import('../data/ko/vocab.json').then((v) => ({ vocab: v.default as Vocab[], kanji: [] })),
};

export async function loadCardSet(lang: LangId): Promise<CardSet> {
  const { vocab, kanji } = await lists[lang]();
  // A scan instead of a Set: adds are rare and the lists stay small, so no second copy of the ids is kept.
  return { lang, has: (id) => vocab.some((v) => vocabCardId(v) === id) || kanji.some((k) => kanjiCardId(k) === id) };
}
