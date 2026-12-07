import { describe, expect, it } from 'vitest';
import { clampNum, defaultState, normalizeState } from './defaults';

const goodCard = { due: '2026-01-02T03:04:05.000Z', stability: 2, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 };

describe('normalizeState', () => {
  it('returns defaults for null/undefined (first launch)', () => {
    expect(normalizeState(null)).toEqual(defaultState());
    expect(normalizeState(undefined)).toEqual(defaultState());
  });

  it('rejects non-objects and arrays', () => {
    expect(() => normalizeState('hello')).toThrow(/not a progress file/);
    expect(() => normalizeState(42)).toThrow();
    expect(() => normalizeState([])).toThrow();
  });

  it('rejects a version newer than 2 with a clear message', () => {
    expect(() => normalizeState({ version: 3, settings: {}, progress: {} })).toThrow(/newer version/);
  });

  it('survives corrupt containers', () => {
    const s = normalizeState({ version: 2, settings: 'x', progress: { ja: { cards: null, script: 5, grammar: [], activity: 'no' }, ko: null } });
    expect(s.progress.ja).toEqual({ cards: {}, script: {}, grammar: {}, activity: {} });
    expect(s.progress.ko).toEqual({ cards: {}, script: {}, grammar: {}, activity: {} });
    expect(s.settings).toEqual(defaultState().settings);
  });

  it('keeps valid cards and drops invalid ones', () => {
    const s = normalizeState({
      version: 2,
      progress: { ja: { cards: {
        ok: goodCard,
        badDate: { ...goodCard, due: 'not a date' },
        nan: { ...goodCard, stability: NaN },
        badState: { ...goodCard, state: 7 },
        fracState: { ...goodCard, state: 1.5 },
        notObj: 5,
        nullCard: null,
      } } },
    });
    expect(Object.keys(s.progress.ja!.cards)).toEqual(['ok']);
    expect(s.progress.ja!.cards.ok).toEqual(goodCard);
  });

  it('drops invalid activity values and __proto__ keys', () => {
    const raw = JSON.parse(`{"version":2,"progress":{"ja":{"cards":{"__proto__":${JSON.stringify(goodCard)}},
      "activity":{"2026-01-01":{"reviews":-3,"lessons":"x","pron":2,"seconds":null,"newCards":1e999},"bogus":{"reviews":1}}}},"__proto__":{"polluted":true}}`);
    const s = normalizeState(raw);
    expect(Object.keys(s.progress.ja!.cards)).toHaveLength(0);
    expect(s.progress.ja!.activity['2026-01-01']).toEqual({ reviews: 0, lessons: 0, pron: 2, seconds: 0, newCards: 0 });
    expect(s.progress.ja!.activity.bogus).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('coerces settings by type and enum, with defaults', () => {
    const d = defaultState().settings;
    const s = normalizeState({ settings: {
      language: 'fr', level: 'god', audioSource: 'cloud', whisperModel: 'huge',
      newPerDay: NaN, dailyGoalMinutes: '30', dailyGoalReviews: 99999, reminderTime: '25:99',
      showRomaji: 'yes', voices: { ja: 4.4, ko: 'x' }, onboarded: true, theme: 'neon',
    } }).settings;
    expect(s.language).toBe(d.language);
    expect(s.level).toBe(d.level);
    expect(s.audioSource).toBe(d.audioSource);
    expect(s.whisperModel).toBe(d.whisperModel);
    expect(s.newPerDay).toBe(d.newPerDay);
    expect(s.dailyGoalMinutes).toBe(30);
    expect(s.dailyGoalReviews).toBe(1000);
    expect(s.reminderTime).toBe(d.reminderTime);
    expect(s.showRomaji).toBe(true);
    expect(s.voices).toEqual({ ja: 4, ko: 0 });
    expect(s.onboarded).toBe(true);
    expect(s.theme).toBe('system');
  });

  it('keeps a valid theme choice', () => {
    expect(normalizeState({ settings: { theme: 'light' } }).settings.theme).toBe('light');
    expect(normalizeState({ settings: { theme: 'dark' } }).settings.theme).toBe('dark');
    expect(normalizeState({ settings: {} }).settings.theme).toBe('system');
  });

  it('accepts a partial state and ignores unknown languages', () => {
    const s = normalizeState({ version: 2, settings: { language: 'ko' }, progress: { xx: { cards: {} }, ko: { cards: { a: goodCard } } } });
    expect(s.settings.language).toBe('ko');
    expect(Object.keys(s.progress).sort()).toEqual(['ja', 'ko']);
    expect(s.progress.ko!.cards.a).toBeDefined();
  });

  it('migrates v1 (top-level progress, kana to script)', () => {
    const s = normalizeState({ version: 1, cards: { a: goodCard }, kana: { あ: { seen: 3, correct: 2 } }, grammar: { g: { best: 80, date: '2026-01-01' } }, activity: {} });
    expect(s.version).toBe(2);
    expect(s.progress.ja!.cards.a).toBeDefined();
    expect(s.progress.ja!.script['あ']).toEqual({ seen: 3, correct: 2 });
    expect(s.progress.ja!.grammar.g.best).toBe(80);
  });

  it('round-trips a valid state', () => {
    const d = defaultState();
    d.progress.ja!.cards.x = goodCard;
    expect(normalizeState(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe('clampNum', () => {
  it('clamps and falls back on non-finite values', () => {
    expect(clampNum(NaN, 1, 10, 5)).toBe(5);
    expect(clampNum(Infinity, 1, 10, 5)).toBe(5);
    expect(clampNum('abc', 1, 10, 5)).toBe(5);
    expect(clampNum('', 1, 10, 5)).toBe(5);
    expect(clampNum(100, 1, 10, 5)).toBe(10);
    expect(clampNum(-3, 1, 10, 5)).toBe(1);
    expect(clampNum('7', 1, 10, 5)).toBe(7);
  });
});
