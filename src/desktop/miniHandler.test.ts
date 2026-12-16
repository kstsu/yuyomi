import { describe, expect, it } from 'vitest';
import { dueCards, handleMiniRequest, type MainContext } from './miniHandler';
import { defaultState } from '../lib/defaults';
import { newCard, previewIntervals, Rating, review } from '../lib/srs';
import type { AppState } from '../lib/types';
import type { CardView, LanguageConfig } from '../languages/types';
import { MINI_REVIEW_LIMIT, type HelloData } from '../lib/miniProtocol';
import { studySource } from '../lib/customDecks';

const now = new Date('2026-12-08T10:00:00');
const past = new Date('2026-12-01T10:00:00');

const views: Record<string, CardView> = {
  'v:v5-1': { front: '水', word: '水', reading: 'みず', meaning: 'water', speak: 'みず', speakKey: '水' },
  'v:v5-2': { front: '火', word: '火', reading: 'ひ', meaning: 'fire', speak: 'ひ' },
  'k:日': { front: '日', frontLarge: true, word: '日', reading: 'ニチ', meaning: 'day, sun', speak: 'にち' },
};
const lang = {
  id: 'ja',
  ttsLocale: 'ja-JP',
  decks: [{ id: 'vocab', label: 'Vocabulary', cardIds: () => Object.keys(views) }],
  cardView: (id: string) => views[id] ?? null,
} as unknown as LanguageConfig;

/** A context whose `update` applies to its own state, like the store would. */
function setup(cards: Record<string, ReturnType<typeof newCard>> = {}) {
  let state: AppState = defaultState();
  state = { ...state, settings: { ...state.settings, language: 'ja' }, progress: { ...state.progress, ja: { ...state.progress.ja!, cards } } };
  const updates: number[] = [];
  const ctx = (): MainContext => ({ state, lang, now, update: (fn) => { state = fn(state); updates.push(1); } });
  return { ctx, get state() { return state; }, updates };
}

describe('hello', () => {
  it('sends due cards with their intervals, the language and the audio settings', () => {
    const t = setup({ 'v:v5-1': newCard(past), 'k:日': newCard(past), 'v:v5-2': review(newCard(past), Rating.Easy, now) });
    const res = handleMiniRequest({ id: 'r1', kind: 'hello' }, t.ctx());
    expect(res.ok).toBe(true);
    const data = (res as { data: HelloData }).data;
    expect(data.lang).toBe('ja');
    expect(data.ttsLocale).toBe('ja-JP');
    expect(Object.keys(data.settings).sort()).toEqual(['audioSource', 'soundVolume', 'sounds', 'voices']);
    expect(data.due.map((c) => c.id).sort()).toEqual(['k:日', 'v:v5-1']);
    expect(data.dueTotal).toBe(2);
    const water = data.due.find((c) => c.id === 'v:v5-1');
    expect(water).toMatchObject({ word: '水', speakKey: '水', intervals: previewIntervals(newCard(past), now) });
    expect(data.due.find((c) => c.id === 'k:日')?.frontLarge).toBe(true);
  });

  it('caps the cards it sends but reports the full count', () => {
    const many: Record<string, CardView> = {};
    const cards: Record<string, ReturnType<typeof newCard>> = {};
    for (let i = 0; i < MINI_REVIEW_LIMIT + 5; i++) { many[`v:v5-${i}`] = views['v:v5-1']!; cards[`v:v5-${i}`] = newCard(past); }
    const big = { ...lang, decks: [{ id: 'vocab', label: 'V', cardIds: () => Object.keys(many) }], cardView: (id: string) => many[id] ?? null } as LanguageConfig;
    const t = setup(cards);
    const { cards: sent, total } = dueCards({ ...t.ctx(), lang: big });
    expect(sent).toHaveLength(MINI_REVIEW_LIMIT);
    expect(total).toBe(MINI_REVIEW_LIMIT + 5);
  });
});

const due = newCard(past).due;

describe('rate', () => {
  it('saves the rating through the store and answers with the saved card\'s next intervals', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    const res = handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due, grade: 3 }, t.ctx());
    const saved = t.state.progress.ja!.cards['v:v5-1']!;
    expect(saved).toEqual(review(newCard(past), Rating.Good, now));
    expect(res).toEqual({ id: 'r', ok: true, data: { intervals: previewIntervals(saved, now) } });
    expect(t.state.progress.ja!.activity['2026-12-08']?.reviews).toBe(1);
  });

  it('sends Again to the mistakes notebook like the Flashcards page', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due, grade: 1 }, t.ctx());
    expect(t.state.progress.ja!.mistakes[0]).toMatchObject({ item: '水', source: 'flashcards' });
  });

  it('refuses cards that are not in the flashcards, or another language, without changing anything', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    expect(handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: 'v:v5-2', due, grade: 3 }, t.ctx()).ok).toBe(false);
    expect(handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ko', cardId: 'v:k1-1', due, grade: 3 }, t.ctx()).ok).toBe(false);
    expect(t.updates).toHaveLength(0);
  });

  it('counts a repeated rating once: the second one is a harmless success that changes nothing', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    const req = { id: 'r', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due, grade: 1 } as const;
    handleMiniRequest(req, t.ctx());
    const afterFirst = t.state;
    const again = handleMiniRequest({ ...req, id: 'r2' }, t.ctx());
    expect(again).toMatchObject({ id: 'r2', ok: true, data: { alreadySaved: true } });
    expect(t.updates).toHaveLength(1);
    expect(t.state).toBe(afterFirst);
    expect(t.state.progress.ja!.activity['2026-12-08']?.reviews).toBe(1);
    expect(t.state.progress.ja!.mistakes).toHaveLength(1);
  });

  it('refuses a rating made against an older due time, even for a different grade', () => {
    const t = setup({ 'v:v5-1': review(newCard(past), Rating.Good, now) });
    const res = handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due, grade: 4 }, t.ctx());
    expect(res.ok && (res.data as { alreadySaved?: boolean }).alreadySaved).toBe(true);
    expect(t.updates).toHaveLength(0);
  });

  it('sends each due card with its due time', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    expect(dueCards(t.ctx()).cards[0]?.due).toBe(due);
  });
});

describe('add and has', () => {
  it('adds a new card once and reports whether it was new', () => {
    const t = setup();
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ja', cardId: 'v:v5-2' }, t.ctx())).toEqual({ id: 'a', ok: true, data: { added: true, inStudy: true } });
    expect(t.state.progress.ja!.cards['v:v5-2']).toEqual(newCard(now));
    expect(handleMiniRequest({ id: 'b', kind: 'add', lang: 'ja', cardId: 'v:v5-2' }, t.ctx())).toEqual({ id: 'b', ok: true, data: { added: false, inStudy: true } });
    expect(t.updates).toHaveLength(1);
  });

  it('refuses words the active language does not know', () => {
    const t = setup();
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ja', cardId: 'v:v4-999' }, t.ctx()).ok).toBe(false);
    expect(t.updates).toHaveLength(0);
  });

  it('adds a card of the other language only when that language has it', () => {
    const t = setup();
    const otherLangCard = { lang: 'ko' as const, cardId: 'v:k1-7', known: true };
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' }, { ...t.ctx(), otherLangCard })).toEqual({ id: 'a', ok: true, data: { added: true, inStudy: null } });
    expect(t.state.progress.ko?.cards['v:k1-7']).toEqual(newCard(now));
  });

  it('refuses a well-formed card id the other language does not have', () => {
    const t = setup();
    const otherLangCard = { lang: 'ko' as const, cardId: 'v:k9-99999', known: false };
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k9-99999' }, { ...t.ctx(), otherLangCard })).toEqual({ id: 'a', ok: false, error: 'kotoba does not know this word.' });
    expect(t.updates).toHaveLength(0);
  });

  it('refuses an add for the other language without a check for that card', () => {
    const t = setup();
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' }, t.ctx()).ok).toBe(false);
    const otherCard = { lang: 'ko' as const, cardId: 'v:k1-8', known: true };
    expect(handleMiniRequest({ id: 'b', kind: 'add', lang: 'ko', cardId: 'v:k1-7' }, { ...t.ctx(), otherLangCard: otherCard }).ok).toBe(false);
    const otherLang = { lang: 'ja' as const, cardId: 'v:k1-7', known: true };
    expect(handleMiniRequest({ id: 'c', kind: 'add', lang: 'ko', cardId: 'v:k1-7' }, { ...t.ctx(), otherLangCard: otherLang }).ok).toBe(false);
    expect(t.updates).toHaveLength(0);
  });

  it('says so when the other language\'s lists could not be read', () => {
    const t = setup();
    const otherLangCard = { lang: 'ko' as const, cardId: 'v:k1-7', known: null };
    expect(handleMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' }, { ...t.ctx(), otherLangCard })).toEqual({ id: 'a', ok: false, error: 'kotoba could not check this word. Try again.' });
    expect(t.updates).toHaveLength(0);
  });

  it('answers settings with the audio settings and no cards', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    const res = handleMiniRequest({ id: 's', kind: 'settings' }, t.ctx());
    expect(res).toMatchObject({ id: 's', ok: true, data: { lang: 'ja', ttsLocale: 'ja-JP' } });
    expect(res.ok && res.data).not.toHaveProperty('due');
    expect(res.ok && res.data).toHaveProperty('settings.soundVolume');
  });

  it('lists which of the given cards are already in the flashcards', () => {
    const t = setup({ 'v:v5-1': newCard(past) });
    expect(handleMiniRequest({ id: 'h', kind: 'has', lang: 'ja', cardIds: ['v:v5-1', 'v:v5-2'] }, t.ctx())).toEqual({ id: 'h', ok: true, data: { ids: ['v:v5-1'] } });
    expect(handleMiniRequest({ id: 'h', kind: 'has', lang: 'ko', cardIds: ['v:k1-1'] }, t.ctx())).toEqual({ id: 'h', ok: true, data: { ids: [] } });
  });
});

describe('own decks in quick review', () => {
  const ownId = 'c:deckaaaa:card0001';
  const content = { decks: { deckaaaa: [{ id: 'card0001', front: 'お疲れ様', back: 'good work', notes: 'said after work' }] } };
  const study = studySource(lang.decks, lang.cardView, [{ id: 'deckaaaa', name: 'Work', enabled: true, size: 1 }], content);

  it('sends due own cards as plain cards when the deck file is loaded', () => {
    const t = setup({ [ownId]: newCard(past), 'v:v5-1': newCard(past) });
    const { cards } = dueCards({ ...t.ctx(), study });
    expect(cards.map((c) => c.id).sort()).toEqual([ownId, 'v:v5-1']);
    expect(cards.find((c) => c.id === ownId)).toMatchObject({ word: 'お疲れ様', meaning: 'good work' });
  });

  it('rates an own card through the same path as built-in cards', () => {
    const t = setup({ [ownId]: newCard(past) });
    const res = handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: ownId, due, grade: 3 }, { ...t.ctx(), study });
    expect(res.ok).toBe(true);
    expect(t.state.progress.ja!.cards[ownId]).toEqual(review(newCard(past), Rating.Good, now));
  });

  it('refuses an own card when the deck file is not loaded', () => {
    const t = setup({ [ownId]: newCard(past) });
    const res = handleMiniRequest({ id: 'r', kind: 'rate', lang: 'ja', cardId: ownId, due, grade: 3 }, t.ctx());
    expect(res.ok).toBe(false);
    expect(t.updates).toHaveLength(0);
  });
});
