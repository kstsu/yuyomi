import type { DayActivity, Mistake, MistakeSource } from './types';

/**
 * Pure helpers for the Notes section: the mistakes notebook (間違いノート / 오답 노트), the daily journal and the
 * per-day list of learned items shown on the study record.
 */

/** The notebook keeps the most recent misses only. */
export const MISTAKES_CAP = 500;
/** One sentence, not an essay. */
export const JOURNAL_MAX = 280;
/** Characters and words remembered per day for the study record tooltip and the year poster. */
export const LEARNED_PER_DAY = 40;
/** Pronunciation scores below this go into the notebook. */
export const PRON_MISTAKE_BELOW = 60;

export const MISTAKE_SOURCES: readonly MistakeSource[] = ['flashcards', 'quiz', 'listening', 'grammar', 'pronunciation', 'conjugation'];

export const SOURCE_LABEL: Record<MistakeSource, string> = {
  flashcards: 'Flashcards',
  quiz: 'Script quiz',
  listening: 'Listening',
  grammar: 'Grammar quiz',
  pronunciation: 'Pronunciation',
  conjugation: 'Conjugation',
};

export type NewMistake = Omit<Mistake, 'id' | 'count' | 'date'>;

export const mistakeId = (source: MistakeSource, item: string) => `${source}:${item}`;

/**
 * Records a miss. The same item from the same source is moved to the top with its count increased, so the
 * notebook never lists a word twice. Newest first, capped at MISTAKES_CAP.
 */
export function addMistake(list: Mistake[], m: NewMistake, day: string): Mistake[] {
  const id = mistakeId(m.source, m.item);
  const prev = list.find((x) => x.id === id);
  const entry: Mistake = { ...m, id, date: day, count: (prev?.count ?? 0) + 1 };
  return [entry, ...list.filter((x) => x.id !== id)].slice(0, MISTAKES_CAP);
}

export function removeMistakes(list: Mistake[], ids: Iterable<string>): Mistake[] {
  const drop = new Set(ids);
  return list.filter((m) => !drop.has(m.id));
}

/** Days newest first, each with its mistakes in notebook order. */
export function groupByDay(list: Mistake[]): [string, Mistake[]][] {
  const map = new Map<string, Mistake[]>();
  for (const m of list) map.set(m.date, [...(map.get(m.date) ?? []), m]);
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
}

/** Adds items to a day's learned list (deduplicated, newest last, capped). */
export function addLearned(day: DayActivity, items: string[]): DayActivity {
  const cur = day.learned ?? [];
  const next = [...cur.filter((x) => !items.includes(x)), ...items.filter((x) => x.trim() !== '')];
  return { ...day, learned: next.slice(-LEARNED_PER_DAY) };
}

export interface Segment { text: string; word?: string }

/** Words longer than this are matched as written; shorter ones only when they contain kanji. */
const HAS_HAN = /\p{Script=Han}/u;

/**
 * The forms of a dictionary word to look for in a sentence. Japanese verbs and adjectives change their ending
 * (食べる → 食べました), Korean ones drop 다 (먹다 → 먹어요), so the stem is searched too when it is still
 * distinctive enough on its own.
 */
export function wordForms(w: string, lang: string): string[] {
  const forms = new Set<string>();
  const chars = [...w];
  const usable = (s: string) => [...s].length >= 2 || HAS_HAN.test(s);
  if (usable(w)) forms.add(w);
  if (lang === 'ja' && chars.length >= 2 && /[うくぐすつぬぶむるい]$/.test(w)) {
    const stem = chars.slice(0, -1).join('');
    if (HAS_HAN.test(stem)) forms.add(stem);
    // 勉強する → 勉強します: the noun part
    const noun = w.endsWith('する') ? chars.slice(0, -2).join('') : '';
    if (noun && HAS_HAN.test(noun)) forms.add(noun);
  }
  if (lang === 'ko' && chars.length >= 3 && w.endsWith('다')) {
    forms.add(chars.slice(0, -1).join(''));
    // 공부하다 → 공부해요: the noun part
    if (chars.length >= 4 && w.endsWith('하다')) forms.add(chars.slice(0, -2).join(''));
  }
  return [...forms];
}

/**
 * Splits `text` into plain and highlighted segments: each highlight is a known word (or its stem) used in the
 * sentence. Longer matches win; matches never overlap.
 */
export function findKnownWords(text: string, words: string[], lang: string): Segment[] {
  const forms: { form: string; word: string }[] = [];
  for (const w of new Set(words)) for (const form of wordForms(w, lang)) forms.push({ form, word: w });
  forms.sort((a, b) => b.form.length - a.form.length);
  const taken: (string | undefined)[] = Array(text.length).fill(undefined);
  for (const { form, word } of forms) {
    let from = 0;
    for (let i = text.indexOf(form, from); i >= 0; i = text.indexOf(form, from)) {
      const free = taken.slice(i, i + form.length).every((x) => x === undefined);
      if (free) for (let k = i; k < i + form.length; k++) taken[k] = `${i}\u0000${word}`;
      from = i + form.length;
    }
  }
  const out: Segment[] = [];
  let i = 0;
  while (i < text.length) {
    const tag = taken[i];
    let j = i + 1;
    while (j < text.length && taken[j] === tag) j++;
    const seg = text.slice(i, j);
    out.push(tag ? { text: seg, word: tag.split('\u0000')[1] } : { text: seg });
    i = j;
  }
  return out;
}

/** The distinct known words used in `text`. */
export function usedWords(text: string, words: string[], lang: string): string[] {
  return [...new Set(findKnownWords(text, words, lang).flatMap((s) => (s.word ? [s.word] : [])))];
}
