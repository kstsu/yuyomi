// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../lib/defaults';
import type { LanguageConfig } from '../languages/types';
import { MINI_REQUEST, MINI_RESPONSE } from '../lib/miniProtocol';

const h = vi.hoisted(() => ({
  update: vi.fn(),
  listen: vi.fn(),
  emitTo: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('../lib/env', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/event', () => ({ listen: h.listen, emitTo: h.emitTo }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: h.invoke }));
vi.mock('../lib/store', async () => {
  const { defaultState: base } = await import('../lib/defaults');
  const state = base();
  const lang = { id: 'ja', ttsLocale: 'ja-JP', decks: [], cardView: () => null } as unknown as LanguageConfig;
  return {
    useApp: () => ({ state, update: h.update }),
    useLang: () => ({ lang, progress: state.progress.ja }),
  };
});

import { useDesktopBridge } from './useDesktopBridge';

type Handler = (e: { payload: unknown }) => void;
const active = new Map<string, Set<Handler>>();
const send = (name: string, payload: unknown) => active.get(name)?.forEach((fn) => fn({ payload }));
const flush = () => new Promise((r) => setTimeout(r, 0));

function Bridge() { useDesktopBridge(); return null; }

beforeEach(() => {
  active.clear();
  Object.values(h).forEach((m) => m.mockReset());
  h.listen.mockImplementation(async (name: string, fn: Handler) => {
    const set = active.get(name) ?? new Set<Handler>();
    set.add(fn);
    active.set(name, set);
    return () => { set.delete(fn); };
  });
  h.invoke.mockResolvedValue({});
  h.emitTo.mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('useDesktopBridge', () => {
  it('under StrictMode keeps one listener for each event, and lets go of both on unmount', async () => {
    const { unmount } = render(<StrictMode><Bridge /></StrictMode>);
    await flush();
    expect(active.get(MINI_REQUEST)?.size).toBe(1);
    expect(active.get('reminder-handled')?.size).toBe(1);
    unmount();
    expect(active.get(MINI_REQUEST)?.size).toBe(0);
    expect(active.get('reminder-handled')?.size).toBe(0);
  });

  it('answers a mini window request once, even under StrictMode', async () => {
    render(<StrictMode><Bridge /></StrictMode>);
    await flush();
    send(MINI_REQUEST, { id: 'r1', kind: 'settings' });
    await flush();
    expect(h.emitTo).toHaveBeenCalledTimes(1);
    expect(h.emitTo).toHaveBeenCalledWith('mini', MINI_RESPONSE, expect.objectContaining({ id: 'r1', ok: true }));
  });

  it('ignores a request it cannot read', async () => {
    render(<Bridge />);
    await flush();
    send(MINI_REQUEST, { id: 'r1', kind: 'launch-missiles' });
    await flush();
    expect(h.emitTo).not.toHaveBeenCalled();
  });

  it('records the reminder as handled for a valid day, and ignores anything else', async () => {
    render(<Bridge />);
    await flush();
    send('reminder-handled', 'not a day');
    expect(h.update).not.toHaveBeenCalled();
    send('reminder-handled', '2026-12-08');
    expect(h.update).toHaveBeenCalledTimes(1);
    const apply = h.update.mock.calls[0]![0] as (s: ReturnType<typeof defaultState>) => ReturnType<typeof defaultState>;
    expect(apply(defaultState()).notifiedOn).toBe('2026-12-08');
  });

  it('sends the desktop settings to the native side on start', async () => {
    render(<Bridge />);
    await flush();
    expect(h.invoke).toHaveBeenCalledWith('desktop_configure', expect.anything());
  });
});
