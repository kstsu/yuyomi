import { describe, expect, it } from 'vitest';
import { evaluateMilestones, knownDates, milestoneView, recordMilestones, streakReachedOn, type ProgressFacts } from './milestones';
import { emptyDay, emptyProgress } from './defaults';
import type { DayActivity } from './types';

const facts = (over: Partial<ProgressFacts> = {}): ProgressFacts => ({
  scripts: [{ id: 'hiragana', title: 'All 46 hiragana learned', learned: 10, total: 46 }], words: 0, grammarDone: 0, ...over,
});
const days = (...keys: string[]): Record<string, DayActivity> => Object.fromEntries(keys.map((k) => [k, { ...emptyDay(), reviews: 1 }]));
const earnedIds = (f: ProgressFacts, streak = 0) => evaluateMilestones(f, streak).filter((m) => m.earned).map((m) => m.id);

describe('evaluateMilestones', () => {
  it('earns nothing for a new learner and shows progress', () => {
    const ms = evaluateMilestones(facts(), 0);
    expect(ms.some((m) => m.earned)).toBe(false);
    expect(ms.find((m) => m.id === 'script:hiragana')).toMatchObject({ value: 10, max: 46 });
  });
  it('earns at the exact thresholds, not before', () => {
    expect(earnedIds(facts({ words: 99 }))).toEqual([]);
    expect(earnedIds(facts({ words: 100 }))).toEqual(['words:100']);
    expect(earnedIds(facts({ words: 500 }))).toEqual(['words:100', 'words:500']);
    expect(earnedIds(facts({ grammarDone: 1 }))).toEqual(['grammar:first']);
    expect(earnedIds(facts(), 6)).toEqual([]);
    expect(earnedIds(facts(), 7)).toEqual(['streak:7']);
    expect(earnedIds(facts({ scripts: [{ id: 'hiragana', title: 'x', learned: 46, total: 46 }] }))).toEqual(['script:hiragana']);
  });
  it('caps progress at the target', () => {
    expect(evaluateMilestones(facts({ words: 250 }), 0).find((m) => m.id === 'words:100')).toMatchObject({ value: 100, max: 100 });
  });
});

describe('streakReachedOn', () => {
  it('finds the day a run reached n', () => {
    const a = days('2026-03-01', '2026-03-02', '2026-03-03', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08');
    expect(streakReachedOn(a, 3)).toBe('2026-03-03');
    expect(streakReachedOn(a, 4)).toBe('2026-03-08');
    expect(streakReachedOn(a, 5)).toBeUndefined();
  });
  it('ignores days without activity', () => {
    expect(streakReachedOn({ '2026-03-01': emptyDay(), '2026-03-02': emptyDay() }, 2)).toBeUndefined();
  });
});

describe('knownDates', () => {
  it('reads the first lesson day and streak days from progress', () => {
    const p = { ...emptyProgress(), grammar: { b: { best: 80, date: '2026-04-02' }, a: { best: 100, date: '2026-03-30' } },
      activity: days('2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06', '2026-05-07') };
    expect(knownDates(p)).toEqual({ 'grammar:first': '2026-03-30', 'streak:7': '2026-05-07' });
  });
});

describe('recordMilestones', () => {
  const ms = evaluateMilestones(facts({ words: 120, grammarDone: 2 }), 0);
  it('on the first check, dates what it can and leaves the rest undated', () => {
    expect(recordMilestones(undefined, ms, { 'grammar:first': '2026-03-30' }, '2026-06-01')).toEqual({ 'words:100': '', 'grammar:first': '2026-03-30' });
  });
  it('saves an empty map on the first check so later milestones get a real day', () => {
    expect(recordMilestones(undefined, evaluateMilestones(facts(), 0), {}, '2026-06-01')).toEqual({});
  });
  it('dates later milestones with today', () => {
    expect(recordMilestones({ 'grammar:first': '2026-03-30' }, ms, {}, '2026-06-01')).toEqual({ 'grammar:first': '2026-03-30', 'words:100': '2026-06-01' });
  });
  it('returns the same object when nothing changed and never drops saved ones', () => {
    const saved = { 'words:100': '2026-01-01', 'script:old': '2026-01-02' };
    expect(recordMilestones(saved, evaluateMilestones(facts({ words: 100 }), 0), {}, '2026-06-01')).toBe(saved);
    expect(recordMilestones(saved, evaluateMilestones(facts({ words: 0 }), 0), {}, '2026-06-01')).toBe(saved);
  });
});

describe('milestoneView', () => {
  it('lists earned ones oldest first and the nearest unearned one per track', () => {
    const ms = evaluateMilestones(facts({ words: 100, grammarDone: 1, scripts: [{ id: 'hiragana', title: 'h', learned: 40, total: 46 }] }), 3);
    const v = milestoneView({ 'words:100': '2026-02-01', 'grammar:first': '' }, ms);
    expect(v.earned.map((m) => [m.id, m.date])).toEqual([['grammar:first', ''], ['words:100', '2026-02-01']]);
    // hiragana is 40/46, words:500 is 100/500, streak:7 is 3/7
    expect(v.next.map((m) => m.id)).toEqual(['script:hiragana', 'streak:7']);
  });
  it('keeps a saved milestone earned even if the facts no longer show it', () => {
    const v = milestoneView({ 'words:100': '2026-02-01' }, evaluateMilestones(facts({ words: 20 }), 0));
    expect(v.earned.map((m) => m.id)).toEqual(['words:100']);
    expect(v.next.some((m) => m.id === 'words:100')).toBe(false);
  });
});
