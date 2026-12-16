import { describe, expect, it } from 'vitest';
import {
  forgetAllDecks,
  DECK_LIMITS, addCard, applyDeckChange, cleanText, createDeck, customCardView, customStudyDecks, customTodo, deleteCards, deleteDeck,
  deckFileMissing, emptyContent, forgetSchedules, importCards, keepSchedule, normalizeCustomDecks, normalizeDeckContent, reconcile, renameDeck,
  serializeContent, studySource, updateCard, type DeckContent,
} from './customDecks';
import { emptyProgress } from './defaults';
import { newCard } from './srs';
import type { CustomDeck } from './types';

/** Deterministic ids: each call returns the next of a fixed list of 8-byte patterns. */
function ids(...parts: string[]) {
  const queue = [...parts];
  return (n: number) => {
    const s = queue.shift() ?? 'zzzzzzzz';
    return Uint8Array.from(s.slice(0, n), (c) => 'abcdefghijklmnopqrstuvwxyz0123456789'.indexOf(c));
  };
}

const deckA: CustomDeck = { id: 'deckaaaa', name: 'Class words', enabled: true, size: 2 };
const deckB: CustomDeck = { id: 'deckbbbb', name: 'Off deck', enabled: false, size: 1 };
const content: DeckContent = {
  decks: {
    deckaaaa: [{ id: 'card0001', front: '猫', back: 'cat', reading: 'ねこ' }, { id: 'card0002', front: '犬', back: 'dog', notes: 'barks' }],
    deckbbbb: [{ id: 'card0003', front: '鳥', back: 'bird' }],
  },
};
const now = new Date('2026-12-10T12:00:00Z');
const past = new Date('2026-12-01T12:00:00Z');

describe('cleanText', () => {
  it('trims, unifies line breaks and drops control characters', () => {
    expect(cleanText('  a\r\nb\rc\u0007\t d ', 100)).toEqual({ text: 'a\nb\nc  d', cut: false });
  });
  it('cuts at the limit without splitting a character made of two code units', () => {
    expect(cleanText('ab😀', 3)).toEqual({ text: 'ab', cut: true });
    expect(cleanText('abcd', 3)).toEqual({ text: 'abc', cut: true });
    expect(cleanText(42, 3)).toEqual({ text: '', cut: false });
  });
});

describe('normalizeCustomDecks (saved deck list)', () => {
  it('keeps valid decks and fills defaults', () => {
    expect(normalizeCustomDecks([{ id: 'deckaaaa', name: ' Class  words ', size: 2.4 }])).toEqual([{ id: 'deckaaaa', name: 'Class words', enabled: true, size: 2 }]);
  });
  it('drops damaged entries, duplicates and anything over the limit', () => {
    const raw = [
      deckA, { ...deckA, name: 'dup' }, { id: '../evil', name: 'x' }, { id: 'deckcccc', name: '   ' }, { id: 'deckdddd' }, null, 'deck',
      { id: 'deckeeee', name: 'Big', enabled: 'yes', size: 1e9 },
    ];
    expect(normalizeCustomDecks(raw)).toEqual([deckA, { id: 'deckeeee', name: 'Big', enabled: true, size: DECK_LIMITS.cards }]);
    const many = Array.from({ length: 60 }, (_, i) => ({ id: `deck${String(i).padStart(4, '0')}`, name: `D${i}`, enabled: true, size: 0 }));
    expect(normalizeCustomDecks(many)).toHaveLength(DECK_LIMITS.decks);
    expect(normalizeCustomDecks('nope')).toEqual([]);
  });
});

describe('keepSchedule', () => {
  const listed = new Set(['deckaaaa']);
  it('keeps built-in ids and own cards of listed decks', () => {
    expect(keepSchedule('v:v5-1', listed)).toBe(true);
    expect(keepSchedule('c:deckaaaa:card0001', listed)).toBe(true);
  });
  it('drops own cards of unknown decks and malformed own ids', () => {
    expect(keepSchedule('c:deckzzzz:card0001', listed)).toBe(false);
    expect(keepSchedule('c:deckaaaa', listed)).toBe(false);
    expect(keepSchedule('c:DECKAAAA:card0001', listed)).toBe(false);
  });
});

describe('normalizeDeckContent (the deck file)', () => {
  it('reads a missing file as no cards', () => {
    expect(normalizeDeckContent(null)).toEqual({ ok: true, content: { decks: {} } });
  });
  it('round-trips what serializeContent writes', () => {
    const r = normalizeDeckContent(JSON.parse(serializeContent(content, [deckA, deckB])));
    expect(r).toEqual({ ok: true, content });
  });
  it('drops damaged cards and decks, and cuts over-long text', () => {
    const raw = {
      version: 1,
      decks: {
        deckaaaa: [
          { id: 'card0001', front: 'ok', back: 'fine' },
          { id: 'card0001', front: 'duplicate id', back: 'x' },
          { id: 'bad id', front: 'a', back: 'b' },
          { id: 'card0002', front: '', back: 'no front' },
          { id: 'card0003', front: 'x'.repeat(500), back: 'long front' },
          'not a card',
        ],
        'not-a-deck': [{ id: 'card0009', front: 'a', back: 'b' }],
        deckbbbb: 'not a list',
      },
    };
    const r = normalizeDeckContent(raw);
    expect(r.ok && r.content.decks.deckaaaa.map((c) => c.id)).toEqual(['card0001', 'card0003']);
    expect(r.ok && r.content.decks.deckaaaa[1].front).toHaveLength(DECK_LIMITS.front);
    expect(r.ok && Object.keys(r.content.decks)).toEqual(['deckaaaa']);
  });
  it('refuses files that are not ours or are from a newer version', () => {
    expect(normalizeDeckContent([1, 2]).ok).toBe(false);
    expect(normalizeDeckContent('text').ok).toBe(false);
    const newer = normalizeDeckContent({ version: 2, decks: {} });
    expect(newer.ok === false && newer.message).toMatch(/newer version/);
  });
  it('stops at the card limit', () => {
    const many = Array.from({ length: DECK_LIMITS.cards + 5 }, (_, i) => ({ id: `c${String(i).padStart(7, '0')}`, front: 'a', back: 'b' }));
    const r = normalizeDeckContent({ version: 1, decks: { deckaaaa: many } });
    expect(r.ok && r.content.decks.deckaaaa).toHaveLength(DECK_LIMITS.cards);
  });
});

describe('serializeContent', () => {
  it('writes only decks that are still listed', () => {
    expect(JSON.parse(serializeContent(content, [deckB]))).toEqual({ version: 1, decks: { deckbbbb: content.decks.deckbbbb } });
  });
});

describe('deck changes', () => {
  it('creates a deck with a fresh id and an empty card list', () => {
    const r = createDeck(content, [deckA], '  Verbs ', ids('newdeck1'));
    expect(r.ok && r.deck).toEqual({ id: 'newdeck1', name: 'Verbs', enabled: true, size: 0 });
    expect(r.ok && r.change.content.decks.newdeck1).toEqual([]);
    expect(r.ok && r.change.decks.map((d) => d.id)).toEqual(['deckaaaa', 'newdeck1']);
  });
  it('never reuses an id that is taken', () => {
    const r = createDeck(content, [deckA], 'Verbs', ids('deckaaaa', 'deckbbbb', 'deckcccc'));
    expect(r.ok && r.deck.id).toBe('deckcccc');
  });
  it('refuses empty and duplicate names, and more decks than the limit', () => {
    expect(createDeck(content, [deckA], '   ').ok).toBe(false);
    const dup = createDeck(content, [deckA], 'class WORDS');
    expect(dup.ok === false && dup.message).toMatch(/already have a deck/);
    const full = Array.from({ length: DECK_LIMITS.decks }, (_, i) => ({ ...deckA, id: `d${String(i).padStart(7, '0')}`, name: `D${i}` }));
    const r = createDeck(emptyContent(), full, 'One more');
    expect(r.ok === false && r.message).toMatch(/50 decks/);
  });
  it('renames, keeping the same name allowed for the same deck', () => {
    expect(renameDeck(content, [deckA, deckB], 'deckaaaa', 'Class words').ok).toBe(true);
    expect(renameDeck(content, [deckA, deckB], 'deckaaaa', 'off deck').ok).toBe(false);
    const r = renameDeck(content, [deckA], 'deckaaaa', 'Kanji I know');
    expect(r.ok && r.change.decks[0].name).toBe('Kanji I know');
  });
  it('adds a card and updates the count', () => {
    const r = addCard(content, [deckA, deckB], 'deckaaaa', { front: ' 魚 ', back: 'fish', reading: 'さかな', notes: '' }, ids('card0009'));
    expect(r.ok && r.card).toEqual({ id: 'card0009', front: '魚', back: 'fish', reading: 'さかな' });
    expect(r.ok && r.change.decks[0].size).toBe(3);
    expect(content.decks.deckaaaa).toHaveLength(2); // the input is not changed
  });
  it('refuses a card without a front or a back', () => {
    expect(addCard(content, [deckA], 'deckaaaa', { front: 'x', back: '  ' }).ok).toBe(false);
  });
  it('refuses a card when the text budget is used up', () => {
    const big: DeckContent = { decks: { deckaaaa: Array.from({ length: 4000 }, (_, i) => ({ id: `c${String(i).padStart(7, '0')}`, front: 'f'.repeat(200), back: 'b'.repeat(300) })) } };
    const r = addCard(big, [deckA], 'deckaaaa', { front: 'one', back: 'more' });
    expect(r.ok === false && r.message).toMatch(/full/);
  });
  it('edits a card in place, keeping its id', () => {
    const r = updateCard(content, [deckA], 'deckaaaa', 'card0002', { front: '犬', back: 'dog (animal)' });
    expect(r.ok && r.change.content.decks.deckaaaa[1]).toEqual({ id: 'card0002', front: '犬', back: 'dog (animal)' });
    expect(updateCard(content, [deckA], 'deckaaaa', 'gone0000', { front: 'a', back: 'b' }).ok).toBe(false);
  });
  it('deletes cards and forgets their schedules', () => {
    const change = deleteCards(content, [deckA, deckB], 'deckaaaa', ['card0001']);
    expect(change.content.decks.deckaaaa.map((c) => c.id)).toEqual(['card0002']);
    expect(change.decks[0].size).toBe(1);
    expect(change.forgetCards).toEqual(['c:deckaaaa:card0001']);
  });
  it('deletes a deck with all its schedules, and nothing else', () => {
    const p = emptyProgress();
    p.decks = [deckA, deckB];
    p.cards = { 'v:v5-1': newCard(past), 'c:deckaaaa:card0001': newCard(past), 'c:deckbbbb:card0003': newCard(past) };
    const change = deleteDeck(content, p.decks, 'deckaaaa');
    const next = applyDeckChange(p, change);
    expect(Object.keys(next.cards)).toEqual(['v:v5-1', 'c:deckbbbb:card0003']);
    expect(next.decks).toEqual([deckB]);
    expect(change.content.decks.deckaaaa).toBeUndefined();
  });
  it('removes the deck list from progress when the last deck goes', () => {
    const p = { ...emptyProgress(), decks: [deckA] };
    expect('decks' in applyDeckChange(p, deleteDeck(content, [deckA], 'deckaaaa'))).toBe(false);
  });
});

describe('importCards', () => {
  it('adds new cards, skips ones already in the deck and counts them', () => {
    const r = importCards(content, [deckA], 'deckaaaa', [
      { front: '猫', back: 'cat' }, { front: '魚', back: 'fish' }, { front: '魚', back: 'fish' }, { front: '', back: 'x' },
    ]);
    expect(r.ok && r.summary).toEqual({ added: 1, duplicates: 2, overLimit: 0 });
    expect(r.ok && r.change.content.decks.deckaaaa.map((c) => c.front)).toEqual(['猫', '犬', '魚']);
    expect(r.ok && r.change.decks[0].size).toBe(3);
  });
  it('stops at the card limit and says how many did not fit', () => {
    const full: DeckContent = { decks: { deckaaaa: Array.from({ length: DECK_LIMITS.cards - 1 }, (_, i) => ({ id: `c${String(i).padStart(7, '0')}`, front: `w${i}`, back: 'm' })) } };
    const r = importCards(full, [deckA], 'deckaaaa', [{ front: 'a', back: 'b' }, { front: 'c', back: 'd' }, { front: 'e', back: 'f' }]);
    expect(r.ok && r.summary).toEqual({ added: 1, duplicates: 0, overLimit: 2 });
  });
});

describe('forgetSchedules', () => {
  it('returns the same object when nothing is forgotten', () => {
    const cards = { a: newCard(past) };
    expect(forgetSchedules(cards, {})).toBe(cards);
    expect(forgetSchedules(cards, { forgetCards: ['c:deckaaaa:none0000'] })).toBe(cards);
  });
});

describe('reconcile (after the deck file loads)', () => {
  it('is null when the list and the file agree', () => {
    expect(reconcile([deckA, deckB], content, { 'c:deckaaaa:card0001': newCard(past) })).toBeNull();
  });
  it('fixes card counts and drops schedules of cards that are gone', () => {
    const cards = { 'v:v5-1': newCard(past), 'c:deckaaaa:card0001': newCard(past), 'c:deckaaaa:gone0000': newCard(past) };
    const fix = reconcile([{ ...deckA, size: 9 }], content, cards);
    expect(fix?.decks[0].size).toBe(2);
    expect(Object.keys(fix?.cards ?? {})).toEqual(['v:v5-1', 'c:deckaaaa:card0001']);
  });
  it('prunes nothing when the file is missing or empty but the list has cards', () => {
    const cards = { 'v:v5-1': newCard(past), 'c:deckaaaa:card0001': newCard(past) };
    expect(reconcile([deckA], emptyContent(), cards)).toBeNull();
    expect(deckFileMissing([deckA], emptyContent())).toBe(true);
  });
  it('still prunes true orphans after a non-empty file loads', () => {
    const cards = { 'c:deckaaaa:card0001': newCard(past), 'c:deckbbbb:card0009': newCard(past) };
    const fix = reconcile([deckA], content, cards);
    expect(Object.keys(fix?.cards ?? {})).toEqual(['c:deckaaaa:card0001']);
  });
  it('is not a missing file for a new user or decks with no cards', () => {
    expect(deckFileMissing(undefined, emptyContent())).toBe(false);
    expect(deckFileMissing([{ ...deckA, size: 0 }], emptyContent())).toBe(false);
    expect(deckFileMissing([deckA], content)).toBe(false);
    expect(reconcile([{ ...deckA, size: 0 }], emptyContent(), {})).toBeNull();
  });
});

describe('forgetAllDecks', () => {
  it('drops the deck list and every own schedule, and keeps the built-in ones', () => {
    const p = emptyProgress();
    p.decks = [deckA];
    p.cards = { 'v:v5-1': newCard(past), 'c:deckaaaa:card0001': newCard(past), 'c:deckbbbb:card0003': newCard(past) };
    const next = forgetAllDecks(p);
    expect(next.decks).toBeUndefined();
    expect(Object.keys(next.cards)).toEqual(['v:v5-1']);
    expect(deckFileMissing(next.decks, emptyContent())).toBe(false);
  });
});

describe('studying own decks', () => {
  it('turns decks that are on into Flashcards decks of full card ids', () => {
    const decks = customStudyDecks([deckA, deckB], content);
    expect(decks.map((d) => [d.id, d.label])).toEqual([['custom:deckaaaa', 'Class words']]);
    expect(decks[0].cardIds('advanced')).toEqual(['c:deckaaaa:card0001', 'c:deckaaaa:card0002']);
  });
  it('shows an own card as written, with its reading and notes', () => {
    expect(customCardView(content, 'c:deckaaaa:card0001')).toEqual({ front: '猫', word: '猫', reading: 'ねこ', meaning: 'cat', speak: 'ねこ', speakKey: '猫', plain: true });
    expect(customCardView(content, 'c:deckaaaa:card0002')).toMatchObject({ reading: '', speak: '犬', notes: 'barks' });
    expect(customCardView(content, 'c:deckaaaa:none0000')).toBeNull();
  });
  it('combines built-in and own decks once the file is loaded', () => {
    const builtIn = [{ id: 'vocab', label: 'Vocabulary', cardIds: () => ['v:v5-1'] }];
    const view = (id: string) => (id === 'v:v5-1' ? { front: '水', word: '水', reading: 'みず', meaning: 'water', speak: 'みず' } : null);
    expect(studySource(builtIn, view, [deckA], null).decks).toBe(builtIn);
    const src = studySource(builtIn, view, [deckA], content);
    expect(src.decks.map((d) => d.id)).toEqual(['vocab', 'custom:deckaaaa']);
    expect(src.cardView('v:v5-1')?.word).toBe('水');
    expect(src.cardView('c:deckaaaa:card0002')?.word).toBe('犬');
  });
  it('counts due and new own cards without the deck file, for decks that are on', () => {
    const cards = {
      'c:deckaaaa:card0001': newCard(past), // due
      'c:deckbbbb:card0003': newCard(past), // deck is off
      'v:v5-1': newCard(past), // built in, not counted here
    };
    expect(customTodo([deckA, deckB], cards, now)).toEqual({ due: 1, fresh: 1 });
    expect(customTodo(undefined, cards, now)).toEqual({ due: 0, fresh: 0 });
  });
});
