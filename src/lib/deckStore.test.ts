import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The desktop path: a fake disk behind the Rust commands.
const disk = new Map<string, string>();
let failWrites = false;
vi.mock('./env', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string, args: unknown, opts?: { headers: Record<string, string> }) => {
    if (cmd === 'decks_read') {
      const text = disk.get((args as { lang: string }).lang);
      return new TextEncoder().encode(text ?? '').buffer;
    }
    if (cmd === 'decks_write') {
      if (failWrites) throw 'The disk is full.';
      disk.set(opts!.headers['x-lang'], new TextDecoder().decode(args as Uint8Array));
      return null;
    }
    if (cmd === 'decks_set_aside') {
      const lang = (args as { lang: string }).lang;
      const old = disk.get(lang);
      if (old !== undefined) disk.set(`${lang}.unreadable`, old);
      disk.delete(lang);
      return null;
    }
    throw new Error(`unknown command ${cmd}`);
  }),
}));

const { decksSnapshot, ensureDecks, loadedDecks, resetDeckStoreForTests, retryDecks, saveDecks, startOverDecks } = await import('./deckStore');

const file = (cards: unknown[]) => JSON.stringify({ version: 1, decks: { deckaaaa: cards } });

beforeEach(() => { disk.clear(); failWrites = false; resetDeckStoreForTests(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { vi.restoreAllMocks(); });

describe('deck store', () => {
  it('starts empty when there is no file yet', async () => {
    await ensureDecks('ja');
    expect(decksSnapshot().status).toBe('ready');
    expect(loadedDecks('ja')).toEqual({ decks: {} });
    expect(loadedDecks('ko')).toBeNull();
  });

  it('loads the file of the active language only', async () => {
    disk.set('ja', file([{ id: 'card0001', front: '水', back: 'water' }]));
    await ensureDecks('ja');
    expect(loadedDecks('ja')?.decks.deckaaaa).toEqual([{ id: 'card0001', front: '水', back: 'water' }]);
    await ensureDecks('ko');
    expect(loadedDecks('ja')).toBeNull();
    expect(loadedDecks('ko')).toEqual({ decks: {} });
  });

  it('saves to disk and then shows the new content', async () => {
    await ensureDecks('ja');
    const content = { decks: { deckaaaa: [{ id: 'card0001', front: '火', back: 'fire' }] } };
    await saveDecks('ja', content, JSON.stringify({ version: 1, ...content }));
    expect(JSON.parse(disk.get('ja')!).decks.deckaaaa[0].front).toBe('火');
    expect(loadedDecks('ja')).toBe(content);
  });

  it('keeps the old content and says why when a save fails', async () => {
    await ensureDecks('ja');
    failWrites = true;
    await expect(saveDecks('ja', { decks: { deckaaaa: [] } }, '{}')).rejects.toThrow('Your decks could not be saved: The disk is full.');
    expect(loadedDecks('ja')).toEqual({ decks: {} });
  });

  it('never overwrites a file it could not read', async () => {
    disk.set('ja', '{ not json');
    await ensureDecks('ja');
    expect(decksSnapshot()).toMatchObject({ status: 'error', error: 'Your decks file could not be read.' });
    await expect(saveDecks('ja', { decks: {} }, '{}')).rejects.toThrow('not loaded');
    expect(disk.get('ja')).toBe('{ not json');
    // A re-render does not reload a broken file; Try again does.
    await ensureDecks('ja');
    expect(decksSnapshot().status).toBe('error');
    disk.set('ja', file([]));
    await retryDecks('ja');
    expect(decksSnapshot().status).toBe('ready');
  });

  it('refuses a file from a newer version', async () => {
    disk.set('ja', JSON.stringify({ version: 99, decks: {} }));
    await ensureDecks('ja');
    expect(decksSnapshot().error).toMatch(/newer version/);
  });

  it('starting over keeps the unreadable file aside and opens empty', async () => {
    disk.set('ja', '{ not json');
    await ensureDecks('ja');
    await startOverDecks('ja');
    expect(disk.get('ja.unreadable')).toBe('{ not json');
    expect(loadedDecks('ja')).toEqual({ decks: {} });
  });

  it('writes one save at a time, in order', async () => {
    await ensureDecks('ja');
    const a = { decks: { deckaaaa: [{ id: 'card0001', front: 'a', back: 'a' }] } };
    const b = { decks: { deckaaaa: [{ id: 'card0001', front: 'b', back: 'b' }] } };
    await Promise.all([saveDecks('ja', a, JSON.stringify(a)), saveDecks('ja', b, JSON.stringify(b))]);
    expect(JSON.parse(disk.get('ja')!).decks.deckaaaa[0].front).toBe('b');
    expect(loadedDecks('ja')).toBe(b);
  });
});
