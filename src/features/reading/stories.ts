/**
 * Graded reading: short stories written with the app's own word lists. This module is the data model and the pure
 * logic (readiness, ordering, furigana, finishing a story); the page and reader are in this folder too.
 *
 * Data: src/data/<lang>/stories.json, fetched only when the Reading page opens. A story is a title and a list of
 * sentences; a sentence is its text, an English translation and its tokens. Joining the token texts gives the
 * sentence. A token may name a word of the language's vocab list (`v`, a vocab id such as "v5-11") and, for
 * Japanese text with kanji, its reading in kana (`r`). Romanization is generated from the reading.
 */
import type { LangId, LangProgress, StoredCard } from '../../lib/types';
import { isLearned } from '../../lib/srs';
import { emptyDay } from '../../lib/defaults';
import { vocabCardId } from '../../languages/cardIds';

export interface StoryToken {
  /** The text as written. */
  t: string;
  /** Vocab id of the word this token is a form of (a content word), if the word list has it. */
  v?: string;
  /** Reading in kana (Japanese, only when the text has kanji). */
  r?: string;
}

export interface StorySentence {
  /** The whole sentence; equals the token texts joined. */
  s: string;
  /** English translation, hidden until asked for. */
  en: string;
  tokens: StoryToken[];
}

export interface Story {
  /** Slug, "<lang>-<name>". Also the key of the read record. */
  id: string;
  /** Level in the vocab list's numbering (JLPT 5 = N5, 4 = N4; Korean 1 = grade A, 3 = grade B). */
  level: number;
  /** English title. */
  en: string;
  title: StoryToken[];
  sentences: StorySentence[];
}

const LOADERS: Record<LangId, () => Promise<Story[]>> = {
  ja: () => import('../../data/ja/stories.json').then((m) => m.default as Story[]),
  ko: () => import('../../data/ko/stories.json').then((m) => m.default as Story[]),
};

/** The stories of a language. Fetched on first use: they are not part of the app's startup code. */
export function loadStories(lang: LangId): Promise<Story[]> {
  return LOADERS[lang]();
}

/** Levels from easiest to hardest, in each language's vocab numbering. */
export const LEVEL_ORDER: Record<LangId, readonly number[]> = { ja: [5, 4, 3, 2, 1], ko: [1, 3, 5] };

/** The harder of two levels. */
export function harderLevel(lang: LangId, a: number, b: number): number {
  const order = LEVEL_ORDER[lang];
  return order.indexOf(b) > order.indexOf(a) ? b : a;
}

/** "Beginner" for the first exam level, "Intermediate" after it; with the exam level in brackets. */
export function levelLabel(lang: LangId, level: number): { name: string; exam: string } {
  const beginner = LEVEL_ORDER[lang][0] === level;
  const exam = lang === 'ja' ? `N${level}` : ({ 1: 'TOPIK 1-2', 3: 'TOPIK 3-4', 5: 'TOPIK 5-6' } as Record<number, string>)[level] ?? 'TOPIK';
  return { name: beginner ? 'Beginner' : 'Intermediate', exam };
}

/** Every token of a story, title included. */
export const allTokens = (story: Story): StoryToken[] => [...story.title, ...story.sentences.flatMap((s) => s.tokens)];

/** The distinct vocab ids a story uses, in order of first appearance. */
export function storyWordIds(story: Story): string[] {
  return [...new Set(allTokens(story).flatMap((t) => (t.v ? [t.v] : [])))];
}

/** A word counts as known once its card has been reviewed at least once or has graduated. */
export function isStudied(card: StoredCard | undefined): boolean {
  return !!card && (card.reps > 0 || isLearned(card));
}

export interface Readiness {
  known: number;
  total: number;
  /** Whole percent, 0-100. A story without listed words counts as fully readable. */
  pct: number;
}

/** How many of a story's distinct words the learner has studied. */
export function readiness(story: Story, cards: LangProgress['cards']): Readiness {
  const ids = storyWordIds(story);
  const known = ids.filter((id) => isStudied(cards[vocabCardId({ id })])).length;
  return { known, total: ids.length, pct: ids.length ? Math.round((known / ids.length) * 100) : 100 };
}

/** Stories with at least this share of known words are recommended. Nothing is ever locked. */
export const READY_PCT = 80;

export interface RankedStory { story: Story; ready: Readiness; read?: string }

/**
 * Most readable first: by share of known words, then easier level, then the order in the file. Read stories keep
 * their place (re-reading is fine), they are only marked.
 */
export function rankStories(lang: LangId, stories: readonly Story[], p: LangProgress): RankedStory[] {
  const order = LEVEL_ORDER[lang];
  return stories
    .map((story, i) => ({ story, i, ready: readiness(story, p.cards), read: p.read?.[story.id] }))
    .sort((a, b) => b.ready.pct - a.ready.pct || order.indexOf(a.story.level) - order.indexOf(b.story.level) || a.i - b.i)
    .map(({ story, ready, read }) => (read ? { story, ready, read } : { story, ready }));
}

/** What to say to TTS for a sentence: Japanese is spoken from its kana, so kanji are never misread. */
export function spokenText(lang: LangId, sentence: StorySentence): string {
  return lang === 'ja' ? sentence.tokens.map((t) => t.r ?? t.t).join('') : sentence.s;
}

/** The reading of a sentence for romanization (kana for Japanese, the text itself for Korean). */
export const sentenceReading = (sentence: StorySentence): string => sentence.tokens.map((t) => t.r ?? t.t).join('');

const KANA_CHAR = /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u;

export interface RubyPart { text: string; rt?: string }

/**
 * Splits a written word and its reading so furigana sit over the kanji only: 食べます / たべます gives 食 (た) and
 * べます. Kana shared at the start and end is left bare; what remains in the middle carries the reading.
 */
export function rubyParts(text: string, reading: string | undefined): RubyPart[] {
  if (!reading || reading === text) return [{ text }];
  const t = [...text], r = [...reading];
  let head = 0;
  while (head < t.length && head < r.length && t[head] === r[head] && KANA_CHAR.test(t[head]!)) head++;
  let tail = 0;
  while (tail < t.length - head && tail < r.length - head && t[t.length - 1 - tail] === r[r.length - 1 - tail] && KANA_CHAR.test(t[t.length - 1 - tail]!)) tail++;
  const mid = t.slice(head, t.length - tail).join('');
  const rt = r.slice(head, r.length - tail).join('');
  if (!mid || !rt) return [{ text }];
  const parts: RubyPart[] = [];
  if (head) parts.push({ text: t.slice(0, head).join('') });
  parts.push({ text: mid, rt });
  if (tail) parts.push({ text: t.slice(t.length - tail).join('') });
  return parts;
}

/** Records a finished story: the read record gets today's day, and today's activity counts one more story. */
export function finishStory(p: LangProgress, storyId: string, day: string): LangProgress {
  const base = p.activity[day] ?? emptyDay();
  return {
    ...p,
    read: { ...p.read, [storyId]: day },
    activity: { ...p.activity, [day]: { ...base, reading: (base.reading ?? 0) + 1 } },
  };
}

const JA_PUNCT: Record<string, string> = { '。': '.', '、': ',', '「': '"', '」': '"', '！': '!', '？': '?' };
/** Particles written with one kana but read differently: は "wa", へ "e", を "o". */
const JA_PARTICLES: Record<string, string> = { 'は': 'wa', 'へ': 'e', 'を': 'o' };

/** Kanji numerals: a number and the counter after it are one word in romaji (六時 rokuji, 一本 ippon). */
const JA_NUMERAL = /^[一二三四五六七八九十百千万]+$/u;

/**
 * Romanization of a sentence. Korean is romanized as written. Japanese is romanized word by word from the kana, with
 * spaces between words, numbers joined to their counters, and the particles は, へ and を spelled as they sound.
 */
export function romanizeSentence(lang: LangId, sentence: StorySentence, romanize: (reading: string) => string): string {
  if (lang !== 'ja') return romanize(sentence.s);
  const parts: { text: string; punct?: 'open' | 'close' }[] = [];
  let reading = '';
  let glue = false;
  const endWord = () => { if (reading) parts.push({ text: romanize(reading) }); reading = ''; };
  for (const t of sentence.tokens) {
    const p = JA_PUNCT[t.t];
    if (p !== undefined) {
      endWord();
      glue = false;
      parts.push({ text: p, punct: t.t === '「' ? 'open' : 'close' });
      continue;
    }
    if (!glue) endWord();
    glue = JA_NUMERAL.test(t.t);
    const particle = !t.v && !reading ? JA_PARTICLES[t.t] : undefined;
    if (particle) parts.push({ text: particle });
    else reading += t.r ?? t.t;
  }
  endWord();
  let out = '';
  let afterOpen = false;
  for (const part of parts) {
    out += part.punct === 'close' || !out || afterOpen ? part.text : ` ${part.text}`;
    afterOpen = part.punct === 'open';
  }
  return out;
}
