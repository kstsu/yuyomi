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
    const empty = { cards: {}, script: {}, grammar: {}, activity: {}, journal: {}, mistakes: [] };
    expect(s.progress.ja).toEqual(empty);
    expect(s.progress.ko).toEqual(empty);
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
    expect(s.progress.ja!.activity['2026-01-01']).toEqual({ reviews: 0, lessons: 0, pron: 2, seconds: 0, newCards: 0, writing: 0 });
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
    d.progress.ja!.activity['2026-03-04'] = { reviews: 3, lessons: 0, pron: 0, seconds: 60, newCards: 1, writing: 1, learned: ['日', '水'] };
    d.progress.ja!.journal['2026-03-04'] = { text: '水を飲みます。' };
    d.progress.ja!.mistakes = [{ id: 'quiz:か', date: '2026-03-04', source: 'quiz', item: 'か', answer: 'ka', given: 'ga', count: 2 }];
    d.settings.accent = '#3f63ad';
    d.settings.heatmapStyle = 'squares';
    d.settings.sounds = false;
    d.settings.soundVolume = 35;
    expect(normalizeState(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe('appearance and sound settings', () => {
  const settings = (v: Record<string, unknown>) => normalizeState({ settings: v }).settings;

  it('defaults to seal red, stamps and sounds on', () => {
    const d = defaultState().settings;
    expect(d.accent).toBe('#c8372d');
    expect(d.heatmapStyle).toBe('stamps');
    expect(d.sounds).toBe(true);
    expect(d.soundVolume).toBe(60);
  });

  it('accepts only hex accents and normalizes them', () => {
    expect(settings({ accent: '#3F63AD' }).accent).toBe('#3f63ad');
    expect(settings({ accent: '#abc' }).accent).toBe('#aabbcc');
    for (const bad of ['red', 'url(x)', '#12345g', '#1234567', 12, null, 'expression(alert(1))']) {
      expect(settings({ accent: bad }).accent, String(bad)).toBe('#c8372d');
    }
  });

  it('validates the heatmap style, sounds flag and volume', () => {
    expect(settings({ heatmapStyle: 'squares' }).heatmapStyle).toBe('squares');
    expect(settings({ heatmapStyle: 'circles' }).heatmapStyle).toBe('stamps');
    expect(settings({ sounds: false }).sounds).toBe(false);
    expect(settings({ sounds: 'no' }).sounds).toBe(true);
    expect(settings({ soundVolume: 150 }).soundVolume).toBe(100);
    expect(settings({ soundVolume: -1 }).soundVolume).toBe(0);
    expect(settings({ soundVolume: 33.6 }).soundVolume).toBe(34);
    expect(settings({ soundVolume: 'loud' }).soundVolume).toBe(60);
  });
});

describe('notes: journal, mistakes and learned items', () => {
  const progress = (ja: Record<string, unknown>) => normalizeState({ version: 2, progress: { ja } }).progress.ja!;

  it('keeps valid journal entries and drops bad days, empty and non-string text', () => {
    const p = progress({ journal: {
      '2026-01-02': { text: '  毎日、日本語を勉強します。 ' },
      'yesterday': { text: 'x' },
      '2026-01-03': { text: '   ' },
      '2026-01-04': { text: 5 },
      '2026-01-05': 'plain string',
    } });
    expect(p.journal).toEqual({ '2026-01-02': { text: '毎日、日本語を勉強します。' } });
  });

  it('caps a journal entry at one sentence length', () => {
    const p = progress({ journal: { '2026-01-02': { text: 'あ'.repeat(1000) } } });
    expect(p.journal['2026-01-02'].text).toHaveLength(280);
  });

  it('keeps valid mistakes, rebuilds ids, removes duplicates and bad rows', () => {
    const ok = { date: '2026-01-02', source: 'listening', item: '水', reading: 'みず', answer: 'water', given: 'fire', count: 3, id: 'forged' };
    const p = progress({ mistakes: [
      ok,
      { ...ok, count: 9 },
      { ...ok, source: 'chat' },
      { ...ok, item: '' },
      { ...ok, date: 'today' },
      { ...ok, item: '火', answer: undefined },
      { ...ok, item: '木', count: -4, given: 7 },
      'nope',
    ] });
    expect(p.mistakes).toEqual([
      { id: 'listening:水', date: '2026-01-02', source: 'listening', item: '水', reading: 'みず', answer: 'water', given: 'fire', count: 3 },
      { id: 'listening:木', date: '2026-01-02', source: 'listening', item: '木', reading: 'みず', answer: 'water', count: 1 },
    ]);
  });

  it('caps the notebook at 500 entries', () => {
    const many = Array.from({ length: 700 }, (_, i) => ({ date: '2026-01-02', source: 'quiz', item: `w${i}`, answer: 'a', count: 1 }));
    expect(progress({ mistakes: many }).mistakes).toHaveLength(500);
  });

  it('keeps short learned items per day, deduplicated and capped', () => {
    const p = progress({ activity: {
      '2026-01-02': { reviews: 1, learned: ['日', '日', '', 5, 'x'.repeat(100), ...Array.from({ length: 60 }, (_, i) => `k${i}`)] },
      '2026-01-03': { reviews: 1, learned: 'nope' },
    } });
    expect(p.activity['2026-01-02'].learned).toHaveLength(40);
    expect(p.activity['2026-01-02'].learned!.at(-1)).toBe('k59');
    expect(p.activity['2026-01-03'].learned).toBeUndefined();
    expect(p.activity['2026-01-03'].writing).toBe(0);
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
