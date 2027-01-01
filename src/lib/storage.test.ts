import { afterEach, describe, expect, test, vi } from 'vitest';
import tauriConfig from '../../src-tauri/tauri.conf.json';
import { defaultState } from './defaults';

const STATE_KEY = 'learn-japanese-state';
/** The app data folder, and a hook to hold a save in flight. */
const disk: { files: Record<string, string>; holdSave: Promise<void> | null } = { files: {}, holdSave: null };
const savedState = (file = 'progress.json'): unknown => (file in disk.files ? JSON.parse(disk.files[file])[STATE_KEY] : undefined);

vi.mock('./env', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (cmd: string, args?: { backup: boolean } | Uint8Array, options?: { headers?: Record<string, string> }) => {
    if (cmd === 'progress_read') return new TextEncoder().encode(disk.files[(args as { backup: boolean }).backup ? 'progress.backup.json' : 'progress.json'] ?? '{}').buffer;
    if (cmd === 'progress_copy_unreadable') { disk.files['progress.unreadable-1.json'] = disk.files['progress.json']; return 'progress.unreadable-1.json'; }
    if (cmd !== 'progress_write') throw new Error(`unexpected command ${cmd}`);
    if (disk.holdSave) await disk.holdSave;
    disk.files[options?.headers?.['x-backup'] ? 'progress.backup.json' : 'progress.json'] = new TextDecoder().decode(args as Uint8Array);
  },
}));

const { flushState, loadBackup, loadState, saveState, saveThenQuit, setSaveBlocked } = await import('./storage');

const stateFrom = (day: string) => ({ ...defaultState(), notifiedOn: day });

afterEach(() => { setSaveBlocked(true); disk.files = {}; disk.holdSave = null; });

test('still finds the progress that existing installs have saved', async () => {
  const state = stateFrom('2026-12-01');
  disk.files['progress.json'] = JSON.stringify({ [STATE_KEY]: state });
  expect(await loadState()).toEqual({ ok: true, state });
  expect(tauriConfig.identifier).toBe('com.learnjapanese.desktop');
});

test('starts empty when nothing has been saved yet', async () => {
  expect(await loadState()).toEqual({ ok: true, state: defaultState() });
  expect(disk.files).toEqual({});
});

describe('a damaged progress file', () => {
  const good = stateFrom('2026-12-01');
  const whole = JSON.stringify({ [STATE_KEY]: good });

  test.each([['cut in half', whole.slice(0, whole.length / 2)], ['empty', ''], ['not an object', 'null'], ['full of zero bytes', '\0\0\0\0']])('that is %s is reported, copied and never overwritten', async (_name, damaged) => {
    disk.files['progress.json'] = damaged;
    expect(await loadState()).toEqual({ ok: false, message: 'The progress file is damaged.', copyName: 'progress.unreadable-1.json' });
    saveState(defaultState());
    await flushState();
    expect(disk.files).toEqual({ 'progress.json': damaged, 'progress.unreadable-1.json': damaged });
  });

  test('can be restored from the backup made at the last good start', async () => {
    disk.files['progress.json'] = whole;
    await loadState();
    disk.files['progress.json'] = whole.slice(0, 20);
    expect((await loadState()).ok).toBe(false);
    expect(await loadBackup()).toEqual(good);
  });
});

test('progress the app cannot read does not replace the backup', async () => {
  const good = stateFrom('2026-12-01');
  disk.files['progress.backup.json'] = JSON.stringify({ [STATE_KEY]: good });
  disk.files['progress.json'] = JSON.stringify({ [STATE_KEY]: 'not progress' });
  expect((await loadState()).ok).toBe(false);
  expect(await loadBackup()).toEqual(good);
});

test('uses the backup an older version kept inside the progress file', async () => {
  const good = stateFrom('2026-12-01');
  disk.files['progress.json'] = JSON.stringify({ [STATE_KEY]: 'not progress', [`${STATE_KEY}.backup`]: good });
  expect((await loadState()).ok).toBe(false);
  expect(await loadBackup()).toEqual(good);
});

test('saving keeps the other entries of the file', async () => {
  const kept = { [`${STATE_KEY}.corrupt-2026`]: 'old data' };
  disk.files['progress.json'] = JSON.stringify({ [STATE_KEY]: stateFrom('2026-12-01'), ...kept });
  await loadState();
  setSaveBlocked(false);
  const next = stateFrom('2026-12-02');
  saveState(next);
  await flushState();
  expect(JSON.parse(disk.files['progress.json'])).toEqual({ [STATE_KEY]: next, ...kept });
});

describe('saveThenQuit', () => {
  test('writes a change still waiting for its debounce before quitting', async () => {
    setSaveBlocked(false);
    const state = { ...defaultState(), notifiedOn: '2026-12-09' };
    saveState(state);
    let savedAtQuit: unknown = 'not quit';
    await saveThenQuit(async () => { savedAtQuit = savedState(); });
    expect(savedAtQuit).toEqual(state);
  });

  test('waits for a slow write to finish before quitting', async () => {
    setSaveBlocked(false);
    let release!: () => void;
    disk.holdSave = new Promise((r) => { release = r; });
    const state = { ...defaultState(), notifiedOn: '2026-12-08' };
    saveState(state);
    const quit = vi.fn(async () => {});
    const done = saveThenQuit(quit);
    await new Promise((r) => setTimeout(r, 10));
    expect(quit).not.toHaveBeenCalled();
    release();
    await done;
    expect(quit).toHaveBeenCalledOnce();
    expect(savedState()).toEqual(state);
  });

  test('quits at once when nothing is pending', async () => {
    setSaveBlocked(false);
    const quit = vi.fn(async () => {});
    await saveThenQuit(quit);
    expect(quit).toHaveBeenCalledOnce();
    expect(savedState()).toBeUndefined();
  });
});
