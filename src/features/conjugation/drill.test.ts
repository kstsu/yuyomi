import { describe, expect, it } from 'vitest';
import type { ConjugationEngine, DrillWord, FormDef } from './types';
import { accuracy, choices, formWeight, formsForStep, isWeak, pickQuestion, recordAnswer } from './drill';

const FORMS: FormDef[] = [
  { id: 'a', label: 'A', hint: '', step: 1, kinds: ['verb'] },
  { id: 'b', label: 'B', hint: '', step: 2, kinds: ['verb'] },
  { id: 'c', label: 'C', hint: '', step: 3, kinds: ['adjective'] },
];
const word = (id: string, kind: DrillWord['kind'] = 'verb'): DrillWord => ({ id, word: id, reading: id, meaning: '', level: 5, kind, group: '' });
const WORDS = [word('v1'), word('v2'), word('j1', 'adjective')];

function fakeEngine(words: DrillWord[] = WORDS, missing: string[] = []): ConjugationEngine {
  return {
    forms: FORMS, words, excluded: [],
    conjugate: (w, f) => (missing.includes(`${w.id}:${f}`) ? null : { written: `${w.id}-${f}`, reading: `${w.id}-${f}`, accepted: [`${w.id}-${f}`], rule: '' }),
    distractors: () => ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7'],
  };
}

/** A fixed sequence of "random" numbers, repeating. */
const seq = (...values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

describe('formsForStep', () => {
  it('adds the forms of each step to the earlier ones', () => {
    expect(formsForStep(FORMS, 1).map((f) => f.id)).toEqual(['a']);
    expect(formsForStep(FORMS, 2).map((f) => f.id)).toEqual(['a', 'b']);
    expect(formsForStep(FORMS, 3).map((f) => f.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('weak forms', () => {
  it('smooths accuracy so a new form is neither weak nor strong', () => {
    expect(accuracy(undefined)).toBe(0.5);
    expect(accuracy({ seen: 2, correct: 2 })).toBe(0.75);
  });

  it('gives weak forms more weight than strong ones', () => {
    expect(formWeight({ seen: 10, correct: 2 })).toBeGreaterThan(formWeight({ seen: 10, correct: 10 }));
    expect(formWeight({ seen: 10, correct: 10 })).toBeGreaterThanOrEqual(1);
  });

  it('only calls a form weak after a few tries', () => {
    expect(isWeak({ seen: 2, correct: 0 })).toBe(false);
    expect(isWeak({ seen: 4, correct: 2 })).toBe(true);
    expect(isWeak({ seen: 4, correct: 3 })).toBe(false);
    expect(isWeak(undefined)).toBe(false);
  });
});

describe('pickQuestion', () => {
  it('asks only forms of the chosen step that fit the word', () => {
    for (let i = 0; i < 20; i++) {
      const q = pickQuestion(fakeEngine(), 2, {}, new Set(), null, seq(i / 20, (19 - i) / 20))!;
      expect(['a', 'b']).toContain(q.form.id);
      expect(q.word.kind).toBe('verb');
    }
  });

  it('picks a weak form more often than a strong one', () => {
    const stats = { a: { seen: 20, correct: 20 }, b: { seen: 20, correct: 2 } };
    const counts = { a: 0, b: 0 } as Record<string, number>;
    for (let i = 0; i < 100; i++) counts[pickQuestion(fakeEngine(), 2, stats, new Set(), null, seq(i / 100, 0))!.form.id]++;
    expect(counts.b).toBeGreaterThan(counts.a);
  });

  it('prefers words at the learner\'s level when there are some', () => {
    const q = pickQuestion(fakeEngine(), 1, {}, new Set(['v2']), null, seq(0, 0))!;
    expect(q.word.id).toBe('v2');
  });

  it('does not ask the same word and form twice in a row', () => {
    const first = pickQuestion(fakeEngine(), 1, {}, new Set(), null, seq(0, 0))!;
    const second = pickQuestion(fakeEngine(), 1, {}, new Set(), first, seq(0, 0))!;
    expect(second.word.id).not.toBe(first.word.id);
  });

  it('skips forms a word does not have, and returns null when nothing is left', () => {
    const engine = fakeEngine([word('v1')], ['v1:a']);
    expect(pickQuestion(engine, 1, {}, new Set(), null)).toBeNull();
    expect(pickQuestion(engine, 2, {}, new Set(), null)?.form.id).toBe('b');
  });
});

describe('choices', () => {
  it('gives the answer and three different wrong options from the likeliest mistakes', () => {
    const out = choices('right', ['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7'], seq(0.3, 0.7, 0.1, 0.9));
    expect(out).toHaveLength(4);
    expect(out).toContain('right');
    expect(new Set(out).size).toBe(4);
    expect(out).not.toContain('x7');
  });
});

describe('recordAnswer', () => {
  it('counts tries and right answers per form without changing the old stats', () => {
    const before = { a: { seen: 1, correct: 1 } };
    const after = recordAnswer(recordAnswer(before, 'a', false), 'b', true);
    expect(after).toEqual({ a: { seen: 2, correct: 1 }, b: { seen: 1, correct: 1 } });
    expect(before).toEqual({ a: { seen: 1, correct: 1 } });
  });
});
