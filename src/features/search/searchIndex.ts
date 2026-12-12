import type { GrammarLesson } from '../../languages/types';
import type { Kanji, Vocab } from '../../lib/types';

/**
 * Search everything: a small in-memory index over one language's vocabulary, kanji and grammar.
 * It is built on first use (see SearchOverlay), not at start-up, and holds only lowercase strings.
 */

export type SearchKind = 'vocab' | 'kanji' | 'grammar';

export interface SearchItem {
  kind: SearchKind;
  /** Vocab id, the kanji character, or the lesson id: what the page needs to find the item again. */
  id: string;
  /** The item as written in the language (a word, a character, a lesson title). */
  title: string;
  /** Reading, when it differs from the title (kana, or a kanji's readings). */
  reading?: string;
  /** One quiet line under it: the meaning, or a grammar pattern (which is written in the language). */
  detail: string;
  /** Exam level chip (N5, TOPIK 1...) is looked up by the UI from this rank. */
  level?: number;
}

export interface SearchGroup { kind: SearchKind; label: string; items: SearchItem[] }

export interface SearchSource {
  vocab: Vocab[];
  kanji: Kanji[];
  grammar: GrammarLesson[];
  /** Reading to Latin letters (romaji, Revised Romanization). */
  romanize: (reading: string) => string;
  /** Typed input to the native phonetic script (romaji to hiragana; identity for Korean). */
  toNative: (input: string) => string;
}

interface Entry {
  item: SearchItem;
  /** Written forms and readings in the language's own script. */
  native: string[];
  /** Romanized readings, without spaces. */
  roman: string[];
  /** English meanings, each already split into single glosses. */
  gloss: string[];
  /** Small nudge for common items, below one step of any field weight. */
  bias: number;
}

export interface SearchIndex { entries: Entry[]; romanize: (s: string) => string; toNative: (s: string) => string }

const GROUP_LABELS: Record<SearchKind, string> = { vocab: 'Vocabulary', kanji: 'Kanji', grammar: 'Grammar' };
export const GROUP_LIMITS: Record<SearchKind, number> = { vocab: 8, kanji: 6, grammar: 5 };
const KINDS: SearchKind[] = ['vocab', 'kanji', 'grammar'];

/** Fold case and width (full-width letters, half-width kana) and squash spaces. */
export function normalizeQuery(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}
const squash = (s: string) => s.replace(/[\s'’.-]/g, '');
const clean = (s: string) => normalizeQuery(s);

const LEADING = /^(to|a|an|the) /;
/** "to eat, to dine; to live on" gives each gloss, and each again without a leading "to", "a" or "the". */
export function splitGlosses(m: string): string[] {
  const out: string[] = [];
  for (const part of m.split(/[,;/]|\(.*?\)/)) {
    const g = clean(part);
    if (!g) continue;
    out.push(g);
    const bare = g.replace(LEADING, '');
    if (bare !== g && bare) out.push(bare);
  }
  return out;
}

export function buildIndex(src: SearchSource): SearchIndex {
  const rom = (reading: string) => squash(clean(src.romanize(reading)));
  const entries: Entry[] = [];
  for (const v of src.vocab) {
    entries.push({
      item: { kind: 'vocab', id: v.id, title: v.w, reading: v.r !== v.w ? v.r : undefined, detail: v.m, level: v.level },
      native: [clean(v.w), clean(v.r)], roman: [rom(v.r)], gloss: splitGlosses(v.m), bias: v.level / 10,
    });
  }
  for (const k of src.kanji) {
    const readings = [...k.on, ...k.kun.map((r) => r.replace(/[.-]/g, ''))].filter(Boolean);
    entries.push({
      item: { kind: 'kanji', id: k.k, title: k.k, reading: readings.slice(0, 4).join('  '), detail: k.meanings.slice(0, 3).join(', '), level: k.level },
      native: [k.k, ...readings.map(clean)], roman: readings.map(rom), gloss: k.meanings.flatMap(splitGlosses), bias: k.level / 10,
    });
  }
  for (const l of src.grammar) {
    // Titles read "か: making questions": the Japanese or Korean part, then the English.
    const at = l.title.search(/[:：]/);
    const head = at < 0 ? l.title : l.title.slice(0, at);
    const tail = at < 0 ? '' : l.title.slice(at + 1).replace(/["“”]/g, '');
    entries.push({
      item: { kind: 'grammar', id: l.id, title: l.title, detail: l.pattern },
      native: [clean(l.pattern), clean(head)], roman: [], gloss: [...splitGlosses(tail), clean(tail)].filter(Boolean), bias: 0,
    });
  }
  return { entries, romanize: src.romanize, toNative: src.toNative };
}

/** 3 exact, 2 starts with, 1 contains, 0 no match. */
export function matchTier(field: string, q: string): 0 | 1 | 2 | 3 {
  if (!q || !field) return 0;
  if (field === q) return 3;
  if (field.startsWith(q)) return 2;
  return field.includes(q) ? 1 : 0;
}

/** Native script matches count most, then romanization, then English meanings. */
const WEIGHT = { native: 3, roman: 2, gloss: 1 } as const;

function scoreEntry(e: Entry, queries: string[], romanQuery: string): number {
  let best = 0;
  const consider = (fields: string[], w: number, qs: string[]) => {
    for (const f of fields) for (const q of qs) {
      const t = matchTier(f, q);
      if (t > 0) best = Math.max(best, t * 10 + w - Math.min(f.length, 99) * 0.001);
    }
  };
  consider(e.native, WEIGHT.native, queries);
  if (romanQuery) consider(e.roman, WEIGHT.roman, [romanQuery]);
  consider(e.gloss, WEIGHT.gloss, queries);
  return best > 0 ? best + e.bias : 0;
}

/** How a query should be treated before searching. */
export type QueryState = 'empty' | 'short' | 'ready';
export function queryState(raw: string): QueryState {
  const q = normalizeQuery(raw);
  if (!q) return 'empty';
  // One Latin letter would match half the list; one character of kana, Hangul or kanji is a real search.
  return q.length < 2 && q.charCodeAt(0) < 128 ? 'short' : 'ready';
}

/** Best matches grouped by type, ranked exact, then prefix, then contains. Groups with the best match come first. */
export function search(index: SearchIndex, raw: string, limits: Record<SearchKind, number> = GROUP_LIMITS): SearchGroup[] {
  if (queryState(raw) !== 'ready') return [];
  const q = normalizeQuery(raw);
  const native = clean(index.toNative(q));
  const queries = native && native !== q ? [q, native] : [q];
  const romanQuery = squash(q);
  const scored: Record<SearchKind, { item: SearchItem; score: number }[]> = { vocab: [], kanji: [], grammar: [] };
  for (const e of index.entries) {
    const score = scoreEntry(e, queries, romanQuery);
    if (score > 0) scored[e.item.kind].push({ item: e.item, score });
  }
  return KINDS
    .map((kind) => ({ kind, rows: scored[kind].sort((a, b) => b.score - a.score).slice(0, limits[kind]) }))
    .filter((g) => g.rows.length > 0)
    .sort((a, b) => b.rows[0].score - a.rows[0].score)
    .map((g) => ({ kind: g.kind, label: GROUP_LABELS[g.kind], items: g.rows.map((r) => r.item) }));
}
