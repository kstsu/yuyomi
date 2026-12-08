import type { LangId } from '../lib/types';

/**
 * Flashcard ids, shared by the language configs and the mini window (which must not import the language modules:
 * they pull in all of a language's data and pages). Vocabulary: "v:<word id>", Japanese kanji: "k:<kanji>".
 */
export const vocabCardId = (v: { id: string }): string => `v:${v.id}`;
export const kanjiCardId = (k: { k: string }): string => `k:${k.k}`;

const PATTERNS: Record<LangId, RegExp> = {
  ja: /^(?:v:v\d-\d{1,5}|k:\p{Script=Han})$/u,
  ko: /^v:k\d-\d{1,5}$/,
};

/** True when `id` has the shape of a card id of `lang` (input from another window is checked with this). */
export function isCardId(lang: LangId, id: unknown): id is string {
  return typeof id === 'string' && id.length <= 24 && PATTERNS[lang].test(id);
}
