import { describe, expect, it } from 'vitest';
import { defaultState, normalizeState } from './defaults';

describe('typing converter setting', () => {
  it('is on by default', () => {
    expect(defaultState().settings.typingConverter).toBe(true);
  });

  it('is on for old saves that do not have it', () => {
    const old = { version: 2, settings: { language: 'ko' }, progress: {} };
    expect(normalizeState(old).settings.typingConverter).toBe(true);
  });

  it('keeps a saved choice', () => {
    const saved = { version: 2, settings: { typingConverter: false }, progress: {} };
    expect(normalizeState(saved).settings.typingConverter).toBe(false);
  });

  it('falls back to on when the saved value is damaged', () => {
    const damaged = { version: 2, settings: { typingConverter: 'no' }, progress: {} };
    expect(normalizeState(damaged).settings.typingConverter).toBe(true);
  });
});

describe('conjugation scores', () => {
  const withScores = (conjugation: unknown) => normalizeState({ version: 2, settings: {}, progress: { ja: { conjugation } } }).progress.ja!;

  it('is absent in old saves and new progress', () => {
    const old = normalizeState({ version: 2, settings: {}, progress: { ja: { cards: {} } } });
    expect(old.progress.ja!.conjugation).toBeUndefined();
  });

  it('keeps valid scores per form', () => {
    expect(withScores({ te: { seen: 5, correct: 3 }, 'adj-nai': { seen: 2, correct: 2 } }).conjugation)
      .toEqual({ te: { seen: 5, correct: 3 }, 'adj-nai': { seen: 2, correct: 2 } });
  });

  it('drops bad form ids and repairs damaged numbers', () => {
    const p = withScores({
      'Te Form': { seen: 1, correct: 1 }, ['x'.repeat(41)]: { seen: 1, correct: 1 },
      past: { seen: -3, correct: 'a' }, te: { seen: 2, correct: 9 }, nai: 'oops',
    });
    expect(p.conjugation).toEqual({ past: { seen: 0, correct: 0 }, te: { seen: 2, correct: 2 } });
  });

  it('leaves the field out when nothing valid is saved', () => {
    expect(withScores(['te']).conjugation).toBeUndefined();
    expect(withScores({ 'BAD ID': { seen: 1, correct: 0 } }).conjugation).toBeUndefined();
  });

  it('keeps conjugation mistakes in the notebook', () => {
    const mistake = { id: 'x', date: '2026-12-01', source: 'conjugation', item: '食べる, て form', answer: '食べて', count: 2 };
    const p = normalizeState({ version: 2, settings: {}, progress: { ja: { mistakes: [mistake] } } }).progress.ja!;
    expect(p.mistakes[0]).toMatchObject({ source: 'conjugation', item: '食べる, て form', count: 2 });
  });
});
