import type { Level, Vocab } from '../../lib/types';
import type { NewMistake } from '../../lib/notebook';
import { exampleSentences, type SentenceSource } from '../../lib/sentences';

export type ListenMode = 'meaning' | 'type' | 'sentence';

/** audio = text to synthesize (kana reading where it helps); display = written form, also the native-recording key. */
export interface ListenItem { audio: string; display: string; reading: string; answer: string }

/** What a listening pool is built from: the language's sentences and its words at a level. */
export interface ListenSource extends SentenceSource { vocab: Vocab[]; vocabFor: (level: Level) => Vocab[] }

/** Words that are short enough to type after one listen: beginners find longer ones unfair. */
const TYPE_MAX_KANA = 5;

export function listeningPool(lang: ListenSource, level: Level, mode: ListenMode): ListenItem[] {
  if (mode === 'sentence') {
    return exampleSentences(lang, lang.vocab).map((s) => ({ audio: s.audio, display: s.text, reading: s.reading, answer: s.en }));
  }
  const words = lang.vocabFor(level).filter((v) => mode === 'meaning' || [...v.r].length <= TYPE_MAX_KANA);
  return words.map((v) => ({ audio: v.r, display: v.w, reading: v.r, answer: v.m }));
}

export function shuffle<T>(a: readonly T[], rng: () => number = Math.random): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/**
 * The right answer and up to three others, in random order. Answers are distinct: two words can share a meaning,
 * which would otherwise give two "right" buttons.
 */
export function answerOptions(item: ListenItem, pool: readonly ListenItem[], rng: () => number = Math.random): string[] {
  const others = [...new Set(pool.map((p) => p.answer))].filter((a) => a !== item.answer);
  return shuffle([item.answer, ...shuffle(others, rng).slice(0, 3)], rng);
}

/** The notebook entry for a wrong listening answer. */
export function listeningMistake(item: ListenItem, mode: ListenMode, given: string): NewMistake {
  return {
    source: 'listening', item: item.display, reading: item.reading,
    answer: mode === 'type' ? item.reading : item.answer, given: given.trim() || undefined,
    note: mode === 'type' ? 'Type what you hear' : mode === 'sentence' ? `Sentence: ${item.answer}` : 'Pick the meaning',
  };
}
