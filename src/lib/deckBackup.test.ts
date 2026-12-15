// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, normalizeState } from './defaults';
import { langList, readDeckFiles, withDeckFiles } from './deckBackup';
import { readAllDecks, resetDeckStoreForTests, restoreDeckFile } from './deckStore';
import type { AppState } from './types';

const KEY = (lang: string) => `kotoba-decks-${lang}`;
const card = (id: string, front: string) => ({ id, front, back: `${front} (meaning)` });
const deckFile = (cards: unknown[]) => JSON.stringify({ version: 1, decks: { deckaaaa: cards } });

function stateWithDeck(): AppState {
  const s = defaultState();
  s.progress.ja = { ...s.progress.ja!, decks: [{ id: 'deckaaaa', name: 'Food', enabled: true, size: 2 }] };
  return s;
}

beforeEach(() => {
  localStorage.clear();
  resetDeckStoreForTests();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('own decks in the backup', () => {
  it('keeps the cards through export and restore', async () => {
    localStorage.setItem(KEY('ja'), deckFile([card('card0001', '水'), card('card0002', '火')]));
    const state = stateWithDeck();

    const { files, failed } = await readAllDecks(['ja', 'ko']);
    expect(failed).toEqual([]);
    const backup = JSON.parse(JSON.stringify(withDeckFiles(state, files)));

    // A new computer: no deck file there.
    localStorage.clear();
    const restored = readDeckFiles(backup, normalizeState(backup));
    expect(restored.failed).toEqual([]);
    await restoreDeckFile('ja', restored.files.ja!);
    expect(JSON.parse(localStorage.getItem(KEY('ja'))!).decks.deckaaaa).toEqual([card('card0001', '水'), card('card0002', '火')]);
    expect(localStorage.getItem(KEY('ko'))).toBeNull();
  });

  it('restores an older backup without deck cards and leaves the deck files alone', () => {
    localStorage.setItem(KEY('ja'), deckFile([card('card0001', '水')]));
    const old = JSON.parse(JSON.stringify(stateWithDeck()));
    expect('deckFiles' in old).toBe(false);
    expect(readDeckFiles(old, normalizeState(old))).toEqual({ files: {}, failed: [] });
    expect(JSON.parse(localStorage.getItem(KEY('ja'))!).decks.deckaaaa).toHaveLength(1);
  });

  it('rejects a malformed deck section without blocking the rest', () => {
    const state = stateWithDeck();
    state.progress.ko = { ...state.progress.ja!, decks: [{ id: 'deckbbbb', name: 'Food', enabled: true, size: 1 }] };
    const backup = {
      ...JSON.parse(JSON.stringify(state)),
      deckFiles: {
        ja: { version: 99, decks: { deckaaaa: [card('card0001', '水')] } },
        ko: { version: 1, decks: { deckbbbb: [card('card0001', '물'), { id: 'bad!', front: 'x' }, 'junk'] } },
      },
    };
    const r = readDeckFiles(backup, normalizeState(backup));
    expect(r.failed).toEqual(['ja']);
    expect(r.files.ja).toBeUndefined();
    expect(JSON.parse(r.files.ko!).decks.deckbbbb).toEqual([card('card0001', '물')]);
    expect(langList(r.failed)).toBe('Japanese');
  });

  it('treats a section that is not an object as failed for every language', () => {
    const backup = { ...JSON.parse(JSON.stringify(stateWithDeck())), deckFiles: 'oops' };
    expect(readDeckFiles(backup, normalizeState(backup))).toEqual({ files: {}, failed: ['ja', 'ko'] });
  });

  it('drops cards of decks the backup does not list, and cuts over-long text', () => {
    const backup = {
      ...JSON.parse(JSON.stringify(stateWithDeck())),
      deckFiles: { ja: { version: 1, decks: { deckaaaa: [{ id: 'card0001', front: 'a'.repeat(500), back: 'b' }], zzzzzzzz: [card('card0001', 'x')] } } },
    };
    const r = readDeckFiles(backup, normalizeState(backup));
    const saved = JSON.parse(r.files.ja!);
    expect(Object.keys(saved.decks)).toEqual(['deckaaaa']);
    expect(saved.decks.deckaaaa[0].front).toHaveLength(200);
  });

  it('reports a deck file that cannot be read when exporting', async () => {
    localStorage.setItem(KEY('ja'), '{not json');
    const { files, failed } = await readAllDecks(['ja']);
    expect(failed).toEqual(['ja']);
    expect(files.ja).toBeUndefined();
  });
});
