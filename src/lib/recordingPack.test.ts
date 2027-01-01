import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { NativeRecording } from './types';

const cacheNative = vi.hoisted(() => vi.fn<(url: string) => Promise<void>>());
vi.mock('./audio', async (original) => ({ ...(await original<typeof import('./audio')>()), cacheNative }));

const { SlowDown } = await import('./audio');
const { downloadRecordings } = await import('./recordingPack');

const list = ['a', 'b', 'c'].map((url) => ({ url }) as NativeRecording);
const urls = () => cacheNative.mock.calls.map(([url]) => url);

beforeEach(() => { vi.useFakeTimers({ now: 0 }); cacheNative.mockReset().mockResolvedValue(undefined); });
afterEach(() => { vi.useRealTimers(); });

test('waits as long as the server asks, then tries the same file again', async () => {
  cacheNative.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new SlowDown('HTTP 429', 600));
  const progress = vi.fn();
  const run = downloadRecordings(list, new AbortController().signal, progress);
  await vi.advanceTimersByTimeAsync(599_999);
  expect(urls()).toEqual(['a', 'b']);
  expect(progress).toHaveBeenLastCalledWith({ done: 1, total: 3, errors: [], resumesAt: 600_000 });
  await vi.advanceTimersByTimeAsync(1);
  await run;
  expect(urls()).toEqual(['a', 'b', 'b', 'c']);
  expect(progress).toHaveBeenLastCalledWith({ done: 3, total: 3, errors: [], resumesAt: null });
});

test('goes on after a file that cannot be downloaded', async () => {
  cacheNative.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('HTTP 404'));
  const progress = vi.fn();
  await downloadRecordings(list, new AbortController().signal, progress);
  expect(urls()).toEqual(['a', 'b', 'c']);
  expect(progress).toHaveBeenLastCalledWith({ done: 3, total: 3, errors: [{ rec: list[1], message: 'HTTP 404' }], resumesAt: null });
});

test('cancelling ends a wait at once', async () => {
  cacheNative.mockRejectedValue(new SlowDown('HTTP 429', 600));
  const ctl = new AbortController();
  const run = downloadRecordings(list, ctl.signal, vi.fn());
  await vi.advanceTimersByTimeAsync(1000);
  ctl.abort();
  await run;
  expect(urls()).toEqual(['a']);
  expect(vi.getTimerCount()).toBe(0);
});
