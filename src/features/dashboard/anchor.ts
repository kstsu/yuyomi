import type { LanguageConfig } from '../../languages/types';
import type { LangProgress } from '../../lib/types';
import { dayKey } from '../../lib/dates';

export interface Anchor { text: string; reading?: string; meaning?: string; caption: string }

/** Before any study: the first character a beginner meets. */
const FIRST: Record<string, Anchor> = {
  ja: { text: 'あ', reading: 'a', meaning: 'The first hiragana', caption: 'Your first character' },
  ko: { text: '한', reading: 'han', meaning: 'The first syllable of 한글, hangul', caption: 'Your first syllable' },
};

type CardLang = Pick<LanguageConfig, 'id' | 'cardView' | 'vocab'>;

/**
 * Reading and meaning of a written form: from the learner's own cards first, then the word list, then (for
 * Japanese) the kanji list. Kana and hangul letters have none.
 */
function describe(lang: CardLang, p: LangProgress, text: string): Pick<Anchor, 'reading' | 'meaning'> {
  for (const id of Object.keys(p.cards)) {
    const v = lang.cardView(id);
    if (v && v.word === text) return { reading: v.reading, meaning: v.meaning };
  }
  const word = lang.vocab.find((v) => v.w === text);
  if (word) return { reading: word.r, meaning: word.m };
  const kanji = [...text].length === 1 ? lang.cardView(`k:${text}`) : null;
  return kanji ? { reading: kanji.reading, meaning: kanji.meaning } : {};
}

/**
 * The one large character or word on Today: the latest thing learned today, else the card reviewed most
 * recently, else the language's first character.
 */
export function anchorFor(lang: CardLang, p: LangProgress, now = new Date()): Anchor {
  const learnedToday = p.activity[dayKey(now)]?.learned;
  const latest = learnedToday?.at(-1);
  if (latest) return { text: latest, ...describe(lang, p, latest), caption: 'Learned today' };

  let best: { id: string; at: string } | null = null;
  for (const [id, c] of Object.entries(p.cards)) {
    if (c.last_review && (!best || c.last_review > best.at)) best = { id, at: c.last_review };
  }
  const v = best && lang.cardView(best.id);
  if (v) return { text: v.word, reading: v.reading, meaning: v.meaning, caption: 'Reviewed most recently' };
  return FIRST[lang.id] ?? { text: lang.id, caption: 'Start here' };
}
