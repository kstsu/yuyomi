// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, normalizeState } from './defaults';
import { langList, readDeckFiles, withDeckFiles } from './deckBackup';
import { readAllDecks, resetDeckStoreForTests, restoreDeckFile } from './deckStore';
import type { LangId } from './types';
import type { AppState } from './types';

/** What the Settings page does with the files of a restore. */
async function applyRestore(files: Partial<Record<LangId, string>>): Promise<void> {
  for (const id of ['ja', 'ko'] as const) { const json = files[id]; if (json !== undefined) await restoreDeckFile(id, json); }
}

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
    const backup = JSON.parse(JSON.stringify(withDeckFiles(state, files).backup));

    // A new computer: no deck file there.
    localStorage.clear();
    const restored = readDeckFiles(backup, normalizeState(backup));
    expect(restored.failed).toEqual([]);
    await restoreDeckFile('ja', restored.files.ja!);
    expect(JSON.parse(localStorage.getItem(KEY('ja'))!).decks.deckaaaa).toEqual([card('card0001', '水'), card('card0002', '火')]);
    expect(localStorage.getItem(KEY('ko'))).toBeNull();
  });

  it('restores an older backup without deck cards and leaves the deck files alone', async () => {
    const before = deckFile([card('card0001', '水')]);
    localStorage.setItem(KEY('ja'), before);
    const old = JSON.parse(JSON.stringify(stateWithDeck()));
    expect('deckFiles' in old).toBe(false);
    const r = readDeckFiles(old, normalizeState(old));
    expect(r).toEqual({ files: {}, failed: [] });
    await applyRestore(r.files); // the same loop the Settings page runs
    expect(localStorage.getItem(KEY('ja'))).toBe(before);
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

  it('does not export a missing deck file as empty decks', async () => {
    const state = stateWithDeck(); // lists a deck with 2 cards, but there is no file
    const { files, failed } = await readAllDecks(['ja']);
    expect(failed).toEqual([]);
    const { backup, missing } = withDeckFiles(state, files);
    expect(missing).toEqual(['ja']);
    expect('deckFiles' in backup).toBe(false);
  });

  it('refuses a section with empty decks while the list says there are cards', () => {
    const backup = { ...JSON.parse(JSON.stringify(stateWithDeck())), deckFiles: { ja: { version: 1, decks: { deckaaaa: [] } } } };
    expect(readDeckFiles(backup, normalizeState(backup))).toEqual({ files: {}, failed: ['ja'] });
    const none = { ...JSON.parse(JSON.stringify(stateWithDeck())), deckFiles: { ja: null } };
    expect(readDeckFiles(none, normalizeState(none)).failed).toEqual(['ja']);
  });

  it('accepts a section with empty decks when the list is empty too', () => {
    const s = stateWithDeck();
    s.progress.ja!.decks = [{ id: 'deckaaaa', name: 'Food', enabled: true, size: 0 }];
    const backup = { ...JSON.parse(JSON.stringify(s)), deckFiles: { ja: { version: 1, decks: { deckaaaa: [] } } } };
    const r = readDeckFiles(backup, normalizeState(backup));
    expect(r.failed).toEqual([]);
    expect(JSON.parse(r.files.ja!).decks).toEqual({ deckaaaa: [] });
  });

  it('ignores a __proto__ key and other unlisted decks without touching prototypes', () => {
    const text = JSON.stringify(stateWithDeck()).slice(0, -1)
      + `,"deckFiles":{"ja":{"version":1,"decks":{"deckaaaa":[{"id":"card0001","front":"a","back":"b"}],"__proto__":[{"id":"card0001","front":"x","back":"y"}],"zzzzzzzz":[{"id":"card0001","front":"x","back":"y"}]}},"__proto__":{"polluted":true}}}`;
    const backup: unknown = JSON.parse(text);
    const r = readDeckFiles(backup, normalizeState(backup));
    expect(r.failed).toEqual([]);
    expect(Object.keys(JSON.parse(r.files.ja!).decks)).toEqual(['deckaaaa']);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('does not let unlisted decks use up the card limit', () => {
    const many = Array.from({ length: 10_000 }, (_, i) => ({ id: `c${String(i).padStart(7, '0')}`, front: 'x', back: 'y' }));
    const backup = { ...JSON.parse(JSON.stringify(stateWithDeck())), deckFiles: { ja: { version: 1, decks: { zzzzzzzz: many, deckaaaa: [card('card0001', '水')] } } } };
    const r = readDeckFiles(backup, normalizeState(backup));
    expect(JSON.parse(r.files.ja!).decks.deckaaaa).toHaveLength(1);
  });

  it('sets an unreadable deck file aside before restoring over it', async () => {
    localStorage.setItem(KEY('ja'), '{broken');
    await restoreDeckFile('ja', deckFile([card('card0001', '水')]));
    expect(JSON.parse(localStorage.getItem(KEY('ja'))!).decks.deckaaaa).toHaveLength(1);
    const kept = Object.keys(localStorage).filter((k) => k.startsWith(`${KEY('ja')}.unreadable`));
    expect(kept).toHaveLength(1);
    expect(localStorage.getItem(kept[0]!)).toBe('{broken');
  });
});
