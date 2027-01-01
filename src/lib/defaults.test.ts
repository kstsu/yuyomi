import { describe, expect, it } from 'vitest';
import { clampNum, defaultState, normalizeState, READ_CAP } from './defaults';

const goodCard = { due: '2026-01-02T03:04:05.000Z', stability: 2, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2 };

describe('normalizeState', () => {
  it('showPitch defaults on, keeps a boolean and ignores junk', () => {
    expect(defaultState().settings.showPitch).toBe(true);
    const load = (v: unknown) => normalizeState({ version: 2, settings: { showPitch: v }, progress: {} }).settings.showPitch;
    expect(load(false)).toBe(false);
    expect(load(true)).toBe(true);
    expect(load('no')).toBe(true);
    expect(load(undefined)).toBe(true);
  });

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
    expect(s.theme).toBe('dark');
  });

  it('keeps a valid theme choice', () => {
    expect(normalizeState({ settings: { theme: 'light' } }).settings.theme).toBe('light');
    expect(normalizeState({ settings: { theme: 'dark' } }).settings.theme).toBe('dark');
    expect(normalizeState({ settings: { theme: 'system' } }).settings.theme).toBe('system');
    expect(normalizeState({ settings: {} }).settings.theme).toBe('dark');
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
    d.settings.heatmapStyle = 'stamps';
    d.settings.sounds = false;
    d.settings.soundVolume = 35;
    d.settings.quickReviewHotkey = 'Alt+Shift+R';
    d.settings.lookupEnabled = false;
    d.settings.nudgesEnabled = true;
    d.settings.nudgesMaxPerDay = 5;
    d.settings.nudgesGapMinutes = 45;
    d.settings.quietStart = '23:30';
    d.settings.quietEnd = '07:15';
    expect(normalizeState(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
});

describe('desktop settings', () => {
  const settings = (v: Record<string, unknown>) => normalizeState({ settings: v }).settings;

  it('defaults: both hotkeys on, nudges off and gentle', () => {
    const d = defaultState().settings;
    expect([d.quickReviewEnabled, d.quickReviewHotkey, d.lookupEnabled, d.lookupHotkey]).toEqual([true, 'Ctrl+Alt+K', true, 'Ctrl+Alt+L']);
    expect([d.nudgesEnabled, d.nudgesMaxPerDay, d.nudgesGapMinutes, d.quietStart, d.quietEnd]).toEqual([false, 3, 90, '22:00', '08:00']);
    // An older save without these fields gets the same defaults.
    expect(settings({ language: 'ko' }).nudgesEnabled).toBe(false);
  });

  it('canonicalizes valid hotkeys and resets invalid ones', () => {
    expect(settings({ quickReviewHotkey: 'alt + ctrl + q' }).quickReviewHotkey).toBe('Ctrl+Alt+Q');
    expect(settings({ quickReviewHotkey: 'Ctrl+Q' }).quickReviewHotkey).toBe('Ctrl+Alt+K');
    expect(settings({ lookupHotkey: '<script>' }).lookupHotkey).toBe('Ctrl+Alt+L');
    expect(settings({ lookupHotkey: 42 }).lookupHotkey).toBe('Ctrl+Alt+L');
  });

  it('never lets both actions share one hotkey', () => {
    expect(settings({ quickReviewHotkey: 'Ctrl+Alt+J', lookupHotkey: 'ctrl+alt+j' })).toMatchObject({ quickReviewHotkey: 'Ctrl+Alt+J', lookupHotkey: 'Ctrl+Alt+L' });
    expect(settings({ quickReviewHotkey: 'Ctrl+Alt+L' })).toMatchObject({ quickReviewHotkey: 'Ctrl+Alt+L', lookupHotkey: 'Ctrl+Alt+K' });
  });

  it('clamps nudge numbers and checks the switches', () => {
    expect(settings({ nudgesMaxPerDay: 0, nudgesGapMinutes: 1 })).toMatchObject({ nudgesMaxPerDay: 1, nudgesGapMinutes: 15 });
    expect(settings({ nudgesMaxPerDay: 99, nudgesGapMinutes: 1e9 })).toMatchObject({ nudgesMaxPerDay: 12, nudgesGapMinutes: 720 });
    expect(settings({ nudgesMaxPerDay: 'NaN', nudgesGapMinutes: null })).toMatchObject({ nudgesMaxPerDay: 3, nudgesGapMinutes: 90 });
    expect(settings({ nudgesMaxPerDay: 4.6 }).nudgesMaxPerDay).toBe(5);
    expect(settings({ nudgesEnabled: 'yes', quickReviewEnabled: 0, lookupEnabled: false })).toMatchObject({ nudgesEnabled: false, quickReviewEnabled: true, lookupEnabled: false });
  });

  it('accepts only HH:MM quiet hours', () => {
    expect(settings({ quietStart: '21:30', quietEnd: '06:00' })).toMatchObject({ quietStart: '21:30', quietEnd: '06:00' });
    expect(settings({ quietStart: '24:00', quietEnd: '7:00' })).toMatchObject({ quietStart: '22:00', quietEnd: '08:00' });
  });
});

describe('appearance and sound settings', () => {
  const settings = (v: Record<string, unknown>) => normalizeState({ settings: v }).settings;

  it('defaults to ink, characters in the menu, squares and sounds on', () => {
    const d = defaultState().settings;
    expect(d.accent).toBe('#1b1c1e');
    expect(d.menuLabels).toBe('characters');
    expect(d.heatmapStyle).toBe('squares');
    expect(d.sounds).toBe(true);
    expect(d.soundVolume).toBe(60);
  });

  it('accepts only hex accents and normalizes them', () => {
    expect(settings({ accent: '#3F63AD' }).accent).toBe('#3f63ad');
    expect(settings({ accent: '#abc' }).accent).toBe('#aabbcc');
    for (const bad of ['red', 'url(x)', '#12345g', '#1234567', 12, null, 'expression(alert(1))']) {
      expect(settings({ accent: bad }).accent, String(bad)).toBe('#1b1c1e');
    }
  });

  it('moves the old default red to ink once, and keeps red or any other color that was chosen', () => {
    expect(settings({ accent: '#c8372d' }).accent).toBe('#1b1c1e');
    expect(settings({ accent: '#c8372d', menuLabels: 'characters' }).accent).toBe('#c8372d');
    expect(settings({ accent: '#3f63ad' }).accent).toBe('#3f63ad');
  });

  it('keeps a valid menu names choice', () => {
    expect(settings({ menuLabels: 'english' }).menuLabels).toBe('english');
    expect(settings({ menuLabels: 'french' }).menuLabels).toBe('characters');
  });

  it('validates the heatmap style, sounds flag and volume', () => {
    expect(settings({ heatmapStyle: 'stamps', menuLabels: 'characters' }).heatmapStyle).toBe('stamps');
    expect(settings({ heatmapStyle: 'stamps' }).heatmapStyle, 'the old default').toBe('squares');
    expect(settings({ heatmapStyle: 'circles', menuLabels: 'characters' }).heatmapStyle).toBe('squares');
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

describe('graded reading progress', () => {
  const progress = (ja: Record<string, unknown>) => normalizeState({ version: 2, progress: { ja } }).progress.ja!;

  it('keeps valid read stories (id to day) and drops bad ids and days', () => {
    const p = progress({ read: {
      'ja-morning': '2026-12-01', 'ja-cat': '2026-12-02',
      'ja-bad-day': 'yesterday', 'ja-number': 5, 'NOT A SLUG': '2026-12-01', '__proto__': '2026-12-01', 'x': '2026-12-01',
    } });
    expect(p.read).toEqual({ 'ja-morning': '2026-12-01', 'ja-cat': '2026-12-02' });
  });

  it('leaves the read record out when there is nothing valid in it', () => {
    expect(progress({}).read).toBeUndefined();
    expect(progress({ read: 'nope' }).read).toBeUndefined();
    expect(progress({ read: ['ja-morning'] }).read).toBeUndefined();
    expect(progress({ read: { 'ja-morning': null } }).read).toBeUndefined();
  });

  it('caps the read record', () => {
    const many = Object.fromEntries(Array.from({ length: READ_CAP + 50 }, (_, i) => [`ja-s${i}`, '2026-12-01']));
    expect(Object.keys(progress({ read: many }).read!)).toHaveLength(READ_CAP);
  });

  it('keeps a positive stories-read count per day and drops a bad one', () => {
    const p = progress({ activity: {
      '2026-12-01': { reviews: 1, reading: 2 },
      '2026-12-02': { reviews: 1, reading: -4 },
      '2026-12-03': { reviews: 1, reading: 'many' },
      '2026-12-04': { reviews: 1 },
    } });
    expect(p.activity['2026-12-01']!.reading).toBe(2);
    expect(p.activity['2026-12-02']).not.toHaveProperty('reading');
    expect(p.activity['2026-12-03']).not.toHaveProperty('reading');
    expect(p.activity['2026-12-04']).not.toHaveProperty('reading');
  });

  it('loads an old save without either field unchanged', () => {
    const old = { version: 2, progress: { ja: { cards: {}, activity: { '2026-01-02': { reviews: 3, lessons: 0, pron: 0, seconds: 0, newCards: 0, writing: 0 } } } } };
    const p = normalizeState(old).progress.ja!;
    expect(p.read).toBeUndefined();
    expect(p.activity['2026-01-02']).toEqual({ reviews: 3, lessons: 0, pron: 0, seconds: 0, newCards: 0, writing: 0 });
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

describe('milestones', () => {
  const progress = (milestones: unknown) => normalizeState({ version: 2, progress: { ja: { milestones } } }).progress.ja!;
  it('stays absent for old saves, so they can be told from new ones', () => {
    expect(progress(undefined).milestones).toBeUndefined();
    expect(progress('nope').milestones).toBeUndefined();
    expect(progress([]).milestones).toBeUndefined();
  });
  it('keeps valid ids with a day or an empty day and drops the rest', () => {
    expect(progress({ 'words:100': '2026-03-04', 'script:hiragana': '', 'bad id': '2026-03-04', 'words:500': '04/03/2026', 'streak:7': 5, '__proto__': '2026-01-01', 'a:b': '2026-13-99x' }).milestones)
      .toEqual({ 'words:100': '2026-03-04', 'script:hiragana': '' });
  });
  it('keeps an empty map, and caps a huge one', () => {
    expect(progress({}).milestones).toEqual({});
    const many = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`words:${i}`, '2026-01-01']));
    expect(Object.keys(progress(many).milestones!)).toHaveLength(60);
  });
});

describe('normalizeState: own decks (issue #18)', () => {
  const deck = { id: 'deckaaaa', name: 'Class words', enabled: true, size: 2 };

  it('loads a save from before own decks unchanged', () => {
    const old = { version: 2, settings: defaultState().settings, progress: { ja: { cards: { 'v:v5-1': goodCard, 'k:日': goodCard }, script: {}, grammar: {}, activity: {}, journal: {}, mistakes: [] } } };
    const s = normalizeState(JSON.parse(JSON.stringify(old)));
    expect(s.progress.ja).toEqual(old.progress.ja);
    expect('decks' in s.progress.ja!).toBe(false);
  });

  it('keeps own decks and the schedules of their cards', () => {
    const s = normalizeState({ version: 2, progress: { ko: { decks: [deck], cards: { 'c:deckaaaa:card0001': goodCard, 'v:k1-1': goodCard } } } });
    expect(s.progress.ko!.decks).toEqual([deck]);
    expect(Object.keys(s.progress.ko!.cards)).toEqual(['c:deckaaaa:card0001', 'v:k1-1']);
  });

  it('drops damaged deck data safely and loses nothing else', () => {
    const s = normalizeState({
      version: 2,
      progress: { ja: {
        decks: [deck, { id: 'bad', name: 'x' }, { id: 'deckbbbb', name: '' }, 'junk'],
        cards: {
          'v:v5-1': goodCard,
          'c:deckaaaa:card0001': goodCard,
          'c:deckzzzz:card0001': goodCard, // its deck is not listed
          'c:deckaaaa': goodCard, // malformed own id
          'c:deckaaaa:card0002': { ...goodCard, due: 'never' },
        },
        journal: { '2026-12-01': { text: '今日は寒い。' } },
        mistakes: [{ source: 'flashcards', item: '水', answer: 'water', date: '2026-12-01', count: 2 }],
      } },
    });
    const ja = s.progress.ja!;
    expect(ja.decks).toEqual([deck]);
    expect(Object.keys(ja.cards)).toEqual(['v:v5-1', 'c:deckaaaa:card0001']);
    expect(ja.journal['2026-12-01'].text).toBe('今日は寒い。');
    expect(ja.mistakes).toHaveLength(1);
  });

  it('drops every own schedule when the deck list itself is damaged', () => {
    const s = normalizeState({ version: 2, progress: { ja: { decks: 'not a list', cards: { 'c:deckaaaa:card0001': goodCard, 'v:v5-1': goodCard } } } });
    expect(Object.keys(s.progress.ja!.cards)).toEqual(['v:v5-1']);
    expect(s.progress.ja!.decks).toBeUndefined();
  });
});
