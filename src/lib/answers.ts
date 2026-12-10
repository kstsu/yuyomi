import { toHiragana } from 'wanakana';
import { normalizeKana } from '../languages/ja/normalize';
import { normalizeKorean } from '../languages/ko/hangul';
import type { LangId } from './types';

/**
 * Checking typed answers. The same answer can arrive in different shapes: romaji converted by the app,
 * kana from the Windows IME, katakana instead of hiragana, decomposed Hangul from a paste, stray spaces.
 * Answers are compared after normalizing those away, so every way of typing passes.
 *
 * - `exact`: the same spelling (after normalizing).
 * - `sound`: spelled differently but pronounced the same, e.g. 머거요 for 먹어요 (typed as romanization,
 *   which follows the sound) or こうひい for コーヒー. Usually counted as right, with the spelling shown.
 * - `wrong`: neither.
 */
export type AnswerMatch = 'exact' | 'sound' | 'wrong';

const SPACE_OR_PUNCT = /[\s\p{P}\p{S}]/gu;
const KEEP_IN_JA = new Set(['ー']);

/** Spelling-level normalization: what counts as the same answer. */
export function normalizeAnswer(text: string, lang: LangId): string {
  if (lang === 'ja') {
    let s = text.normalize('NFKC').toLowerCase().trim();
    // Katakana to hiragana by code point keeps ー, so コーヒー and こーひー are the same spelling.
    s = s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    // Romaji left over (system keyboard off, or the converter turned off) still counts.
    s = s.replace(/[a-z'-]+/g, (run) => toHiragana(run, { passRomaji: false }));
    return s.replace(SPACE_OR_PUNCT, (c) => (KEEP_IN_JA.has(c) ? c : ''));
  }
  return text.normalize('NFC').trim().replace(SPACE_OR_PUNCT, '');
}

/** Pronunciation-level normalization, as used by the pronunciation checker. */
function soundOf(text: string, lang: LangId): string {
  return lang === 'ja' ? normalizeKana(text) : normalizeKorean(text);
}

/** Compare a typed answer with every accepted spelling. Empty answers are always wrong. */
export function matchAnswer(given: string, accepted: readonly string[], lang: LangId): AnswerMatch {
  const g = normalizeAnswer(given, lang);
  if (!g) return 'wrong';
  if (accepted.some((a) => normalizeAnswer(a, lang) === g)) return 'exact';
  const sound = soundOf(given, lang);
  if (sound && accepted.some((a) => soundOf(a, lang) === sound)) return 'sound';
  return 'wrong';
}
