import { afterEach, describe, expect, test, vi } from 'vitest';
import { defaultState } from './defaults';

/** The progress file as the fake store last saved it, and a hook to hold a save in flight. */
const disk: { saved: unknown; pending: unknown; holdSave: Promise<void> | null } = { saved: undefined, pending: undefined, holdSave: null };

vi.mock('./env', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/plugin-store', () => ({
  load: () => Promise.resolve({
    get: () => Promise.resolve(undefined),
    set: (_k: string, v: unknown) => { disk.pending = v; return Promise.resolve(); },
    save: async () => { if (disk.holdSave) await disk.holdSave; disk.saved = disk.pending; },
  }),
}));

const { saveState, saveThenQuit, setSaveBlocked } = await import('./storage');

afterEach(() => { disk.saved = undefined; disk.pending = undefined; disk.holdSave = null; });

describe('saveThenQuit', () => {
  test('writes a change still waiting for its debounce before quitting', async () => {
    setSaveBlocked(false);
    const state = { ...defaultState(), notifiedOn: '2026-12-09' };
    saveState(state);
    let savedAtQuit: unknown = 'not quit';
    await saveThenQuit(async () => { savedAtQuit = disk.saved; });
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
    expect(disk.saved).toEqual(state);
  });

  test('quits at once when nothing is pending', async () => {
    setSaveBlocked(false);
    const quit = vi.fn(async () => {});
    await saveThenQuit(quit);
    expect(quit).toHaveBeenCalledOnce();
    expect(disk.saved).toBeUndefined();
  });
});
