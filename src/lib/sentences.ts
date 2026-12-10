import type { Vocab } from './types';
import type { PronTarget } from './store';
import type { GrammarLesson } from '../languages/types';

/**
 * One example sentence of the active language, as used by the listening quiz, shadowing and Study now.
 * `audio` is what is spoken (the kana reading for Japanese, so kanji are read correctly), `reading` is the phonetic
 * form the pronunciation check scores against, `word` the vocabulary word the sentence was written for (if any).
 */
export interface Sentence { text: string; reading: string; audio: string; en: string; word?: string }

/** The two sources of example sentences: the vocabulary's examples and the grammar lessons' examples. */
export interface SentenceSource { id: string; grammar: GrammarLesson[] }

/**
 * Every example sentence for the given vocabulary (pass the level's words to stay at the learner's level) plus the
 * grammar examples, which are all beginner sentences. A sentence that appears twice is listed once.
 */
export function exampleSentences(lang: SentenceSource, vocab: Vocab[]): Sentence[] {
  // Japanese examples carry a kana reading; Korean is written as it sounds, so text and reading are the same.
  const speakReading = lang.id === 'ja';
  const fromVocab = vocab.flatMap((v) => (v.ex ? [{
    text: v.ex.s, reading: v.ex.r, audio: speakReading ? v.ex.r : v.ex.s, en: v.ex.en, word: v.w,
  }] : []));
  // Grammar examples are written in kana (ja) or Hangul (ko); `r` there is romanization, not a reading.
  const fromGrammar = lang.grammar.flatMap((g) => g.examples.map((e) => ({ text: e.ja, reading: e.ja, audio: e.ja, en: e.en })));
  const seen = new Set<string>();
  return [...fromVocab, ...fromGrammar].filter((s) => {
    if (seen.has(s.text)) return false;
    seen.add(s.text);
    return true;
  });
}

/** Length in characters, ignoring spaces and punctuation, so short sentences can be offered first. */
export function sentenceLength(s: Sentence): number {
  return [...s.text.replace(/[\p{P}\p{S}\s]/gu, '')].length;
}

/**
 * A sentence to say aloud, picked with `rng` (a number in [0, 1)):
 * one written for a word in `preferWords` when there is one (practice what was just studied), otherwise one of the
 * shorter half of the pool, which suits beginners. Null when there are no sentences at all.
 */
export function pickSentence(pool: Sentence[], preferWords: readonly string[], rng: () => number): Sentence | null {
  if (!pool.length) return null;
  const want = new Set(preferWords);
  const related = pool.filter((s) => s.word !== undefined && want.has(s.word));
  if (related.length) return related[Math.floor(rng() * related.length)];
  const byLength = [...pool].sort((a, b) => sentenceLength(a) - sentenceLength(b));
  const short = byLength.slice(0, Math.max(1, Math.ceil(byLength.length / 2)));
  return short[Math.floor(rng() * short.length)];
}

/** A sentence as a pronunciation target: scored against its reading, with the written form as a known spelling. */
export const sentenceTarget = (s: Sentence): PronTarget => ({ text: s.text, reading: s.reading, meaning: s.en, alternatives: [s.text] });
