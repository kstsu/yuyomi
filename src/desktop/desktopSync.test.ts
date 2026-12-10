import { describe, expect, it } from 'vitest';
import { desktopConfig, dueTimes, MAX_DUE_TIMES, studyStatus } from './desktopSync';
import { defaultState, emptyDay, emptyProgress } from '../lib/defaults';
import { newCard } from '../lib/srs';

const decks = [{ id: 'vocab', label: 'V', cardIds: () => ['v1', 'v2', 'v3'] }];

describe('desktopConfig', () => {
  it('sends the desktop, reminder and appearance settings in the shape Rust expects', () => {
    const s = defaultState().settings;
    expect(desktopConfig(s)).toEqual({
      quickReview: { enabled: true, hotkey: 'Ctrl+Alt+K' },
      lookup: { enabled: true, hotkey: 'Ctrl+Alt+L' },
      nudges: { enabled: false, maxPerDay: 3, gapMinutes: 90, quietStart: '22:00', quietEnd: '08:00' },
      reminder: { enabled: s.reminderEnabled, time: s.reminderTime, goalReviews: s.dailyGoalReviews, goalMinutes: s.dailyGoalMinutes },
      appearance: { theme: s.theme, accent: s.accent, language: s.language },
    });
  });
});

describe('dueTimes', () => {
  it('lists due times of cards in the decks only, oldest first', () => {
    const cards = {
      v2: newCard(new Date('2026-12-05T10:00:00Z')),
      v1: newCard(new Date('2026-12-03T10:00:00Z')),
      x9: newCard(new Date('2026-12-01T10:00:00Z')),
    };
    expect(dueTimes(cards, decks, 'beginner')).toEqual([Date.parse('2026-12-03T10:00:00Z'), Date.parse('2026-12-05T10:00:00Z')]);
  });

  it('skips unreadable dates and caps the list', () => {
    expect(dueTimes({ v1: { ...newCard(), due: 'soon' } }, decks, 'beginner')).toEqual([]);
    const ids = Array.from({ length: MAX_DUE_TIMES + 10 }, (_, i) => `c${i}`);
    const cards = Object.fromEntries(ids.map((id) => [id, newCard()]));
    expect(dueTimes(cards, [{ id: 'all', label: 'A', cardIds: () => ids }], 'beginner')).toHaveLength(MAX_DUE_TIMES);
  });
});

describe('studyStatus', () => {
  it('counts today\'s answers across languages and passes on the reminder day', () => {
    const state = defaultState();
    const ja = emptyProgress();
    ja.activity['2026-12-08'] = { ...emptyDay(), reviews: 4 };
    const ko = emptyProgress();
    ko.activity['2026-12-08'] = { ...emptyDay(), reviews: 3 };
    ko.activity['2026-12-07'] = { ...emptyDay(), reviews: 50 };
    const s = { ...state, progress: { ja, ko }, notifiedOn: '2026-12-07' };
    expect(studyStatus(s, [1, 2], new Date('2026-12-08T12:00:00'))).toEqual({ dueAt: [1, 2], day: '2026-12-08', reviewsToday: 7, reminderSentOn: '2026-12-07' });
    expect(studyStatus(state, [], new Date('2026-12-08T12:00:00')).reminderSentOn).toBeNull();
  });
});

describe('dueTimes with own decks', () => {
  it('counts own cards of decks that are on, told apart by the deck in the id', () => {
    const cards = {
      v1: newCard(new Date('2026-12-03T10:00:00Z')),
      'c:deckaaaa:card0001': newCard(new Date('2026-12-04T10:00:00Z')),
      'c:deckbbbb:card0001': newCard(new Date('2026-12-05T10:00:00Z')),
    };
    expect(dueTimes(cards, decks, 'beginner', new Set(['deckaaaa']))).toEqual([Date.parse('2026-12-03T10:00:00Z'), Date.parse('2026-12-04T10:00:00Z')]);
    expect(dueTimes(cards, decks, 'beginner')).toEqual([Date.parse('2026-12-03T10:00:00Z')]);
  });
});
