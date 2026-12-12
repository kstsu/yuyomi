// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Appearance, MiniMode } from './native';

type Init = { mode: MiniMode | null; appearance: Appearance };
const appearance: Appearance = { theme: 'system', accent: '', language: 'ja' };

const native = vi.hoisted(() => ({
  miniInit: vi.fn(),
  refresh: null as null | (() => void),
}));

vi.mock('./native', () => ({
  connectToMain: vi.fn(() => new Promise(() => {})),
  miniClose: vi.fn(),
  miniReady: vi.fn(),
  miniInit: native.miniInit,
  onRefresh: (on: () => void) => { native.refresh = on; return () => { native.refresh = null; }; },
}));
vi.mock('./QuickReview', () => ({ QuickReview: () => <p>review screen</p> }));
vi.mock('./LookupView', () => ({ LookupView: () => <p>lookup screen</p> }));

import { MiniApp } from './MiniApp';

/** A promise the test settles by hand, to order overlapping loads. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => { native.miniInit.mockReset(); vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { cb(); return 0; }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('MiniApp loading', () => {
  it('shows the error screen when the first load fails, and clears it when a later load works', async () => {
    native.miniInit.mockRejectedValueOnce(new Error('no request yet'));
    render(<MiniApp />);
    expect((await screen.findByRole('alert')).textContent).toContain('no request yet');

    native.miniInit.mockResolvedValueOnce({ mode: { mode: 'review' }, appearance } satisfies Init);
    await act(async () => { native.refresh?.(); });
    expect(await screen.findByText('review screen')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('treats a request it cannot read as a failure instead of falling back to quick review', async () => {
    native.miniInit.mockResolvedValueOnce({ mode: null, appearance } satisfies Init);
    render(<MiniApp />);
    expect((await screen.findByRole('alert')).textContent).toContain('does not understand');
    expect(screen.queryByText('review screen')).toBeNull();
  });

  it('ignores a slow older load that finishes after a newer one', async () => {
    const slow = deferred<Init>();
    native.miniInit.mockReturnValueOnce(slow.promise);
    render(<MiniApp />);
    native.miniInit.mockResolvedValueOnce({ mode: { mode: 'lookupProblem', problem: 'no-selection', notice: null }, appearance } satisfies Init);
    await act(async () => { native.refresh?.(); });
    expect(await screen.findByText('lookup screen')).toBeTruthy();
    await act(async () => { slow.resolve({ mode: { mode: 'review' }, appearance }); });
    expect(screen.queryByText('review screen')).toBeNull();
    expect(screen.getByText('lookup screen')).toBeTruthy();
  });

  it('ignores a slow older failure that arrives after a newer success', async () => {
    const slow = deferred<Init>();
    native.miniInit.mockReturnValueOnce(slow.promise.then(() => { throw new Error('late failure'); }));
    render(<MiniApp />);
    native.miniInit.mockResolvedValueOnce({ mode: { mode: 'review' }, appearance } satisfies Init);
    await act(async () => { native.refresh?.(); });
    await screen.findByText('review screen');
    await act(async () => { slow.resolve({ mode: null, appearance }); });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('MiniApp keys', () => {
  const press = (init: KeyboardEventInit) => {
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    document.body.dispatchEvent(e);
    return e;
  };

  it.each<[string, MiniMode]>([
    ['review screen', { mode: 'review' }],
    ['lookup screen', { mode: 'lookupProblem', problem: 'no-selection', notice: null }],
  ])('keeps the browser find bar away on the %s', async (text, mode) => {
    native.miniInit.mockResolvedValueOnce({ mode, appearance } satisfies Init);
    render(<MiniApp />);
    await screen.findByText(text);
    expect(press({ key: 'f', code: 'KeyF', ctrlKey: true }).defaultPrevented).toBe(true);
    expect(press({ key: 'Process', code: 'KeyF', ctrlKey: true }).defaultPrevented).toBe(true);
    expect(press({ key: 'f', code: 'KeyF' }).defaultPrevented).toBe(false);
    expect(press({ key: 'c', code: 'KeyC', ctrlKey: true }).defaultPrevented).toBe(false);
  });
});
