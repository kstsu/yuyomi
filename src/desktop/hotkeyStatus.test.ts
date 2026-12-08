import { afterEach, describe, expect, test, vi } from 'vitest';

const invoke = vi.fn<(cmd: string, args: { paused: boolean }) => Promise<unknown>>();
vi.mock('../lib/env', () => ({ isTauri: () => true }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: (cmd: string, args: { paused: boolean }) => invoke(cmd, args) }));

const { pauseHotkeys } = await import('./hotkeyStatus');

/** A promise the test resolves by hand. */
function deferred() {
  let resolve!: (v: unknown) => void;
  const promise = new Promise<unknown>((r) => { resolve = r; });
  return { promise, resolve };
}

afterEach(() => { invoke.mockReset(); });

describe('pauseHotkeys', () => {
  test('sends a resume only after the earlier pause has finished', async () => {
    const first = deferred();
    invoke.mockReturnValueOnce(first.promise).mockResolvedValue({});

    const pause = pauseHotkeys(true);
    const resume = pauseHotkeys(false);
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    // Give the chain a chance to (wrongly) send the resume while the pause is still running.
    await new Promise((r) => setTimeout(r, 10));
    expect(invoke).toHaveBeenCalledTimes(1);

    first.resolve({});
    await Promise.all([pause, resume]);
    expect(invoke.mock.calls.map(([, a]) => a.paused)).toEqual([true, false]);
  });

  test('keeps going after a failed call', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    invoke.mockRejectedValueOnce(new Error('gone')).mockResolvedValue({});

    await pauseHotkeys(true);
    await pauseHotkeys(false);

    expect(invoke.mock.calls.map(([, a]) => a.paused)).toEqual([true, false]);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });
});
