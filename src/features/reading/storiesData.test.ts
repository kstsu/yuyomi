import { describe, expect, it } from 'vitest';
import jaStories from '../../data/ja/stories.json';
import koStories from '../../data/ko/stories.json';
import jaVocab from '../../data/ja/vocab.json';
import koVocab from '../../data/ko/vocab.json';
import type { LangId, Vocab } from '../../lib/types';
import { allTokens, harderLevel, LEVEL_ORDER, type Story } from './stories';

/** Checks the shipped stories: every rule a story author must follow is one test here. */
const DATA: Record<LangId, { stories: Story[]; vocab: Map<string, Vocab> }> = {
  ja: { stories: jaStories as Story[], vocab: new Map((jaVocab as Vocab[]).map((v) => [v.id, v])) },
  ko: { stories: koStories as Story[], vocab: new Map((koVocab as Vocab[]).map((v) => [v.id, v])) },
};

const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const HAN = /\p{Script=Han}/u;

describe.each(['ja', 'ko'] as const)('%s stories', (lang) => {
  const { stories, vocab } = DATA[lang];

  it('has about ten stories, mostly at the first level and some at the next', () => {
    const [first, second] = LEVEL_ORDER[lang];
    const atFirst = stories.filter((s) => s.level === first).length;
    const atSecond = stories.filter((s) => s.level === second).length;
    expect(stories.length).toBeGreaterThanOrEqual(10);
    expect(atFirst).toBeGreaterThan(atSecond);
    expect(atSecond).toBeGreaterThanOrEqual(2);
    expect(atFirst + atSecond).toBe(stories.length);
  });

  it('gives every story a unique slug id in this language, an English title and 4 to 10 sentences', () => {
    expect(new Set(stories.map((s) => s.id)).size).toBe(stories.length);
    for (const s of stories) {
      expect(s.id, s.id).toMatch(new RegExp(`^${lang}-[a-z0-9-]+$`));
      expect(s.en.trim(), s.id).not.toBe('');
      expect(s.title.length, s.id).toBeGreaterThan(0);
      expect(s.sentences.length, s.id).toBeGreaterThanOrEqual(4);
      expect(s.sentences.length, s.id).toBeLessThanOrEqual(10);
    }
  });

  it('only uses vocab ids that exist in the word list', () => {
    for (const s of stories) for (const t of allTokens(s)) if (t.v !== undefined) expect(vocab.has(t.v), `${s.id}: ${t.t} → ${t.v}`).toBe(true);
  });

  it('writes readings in kana, and gives every Japanese token with kanji one', () => {
    for (const s of stories) {
      for (const t of allTokens(s)) {
        if (t.r !== undefined) expect(t.r, `${s.id}: ${t.t}`).toMatch(KANA);
        if (lang === 'ja' && HAN.test(t.t)) expect(t.r, `${s.id}: ${t.t} has no reading`).toBeDefined();
        if (lang === 'ko') expect(t.r, `${s.id}: ${t.t}`).toBeUndefined();
      }
    }
  });

  it('joins the token texts into exactly the sentence', () => {
    for (const s of stories) {
      for (const x of s.sentences) {
        expect(x.tokens.map((t) => t.t).join(''), s.id).toBe(x.s);
        expect(x.tokens.every((t) => t.t.length > 0), `${s.id}: empty token in ${x.s}`).toBe(true);
      }
    }
  });

  it("sets each story's level to the hardest level of its words", () => {
    for (const s of stories) {
      const levels = allTokens(s).flatMap((t) => (t.v ? [vocab.get(t.v)!.level] : []));
      const hardest = levels.reduce((a, b) => harderLevel(lang, a, b), LEVEL_ORDER[lang][0]!);
      expect(s.level, s.id).toBe(hardest);
    }
  });

  it('translates every sentence in plain text, without em or en dashes', () => {
    for (const s of stories) {
      for (const x of s.sentences) {
        expect(x.en.trim(), `${s.id}: ${x.s}`).not.toBe('');
        expect(x.en, `${s.id}: ${x.s}`).not.toMatch(/[–—]/);
      }
    }
  });

  it('links most of its words to the word list (content words carry a vocab id)', () => {
    for (const s of stories) {
      const linked = new Set(allTokens(s).flatMap((t) => (t.v ? [t.v] : [])));
      expect(linked.size, s.id).toBeGreaterThanOrEqual(10);
    }
  });
});
