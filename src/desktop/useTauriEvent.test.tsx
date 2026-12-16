// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({ inside: true, listen: vi.fn() }));
vi.mock('../lib/env', () => ({ isTauri: () => tauri.inside }));
vi.mock('@tauri-apps/api/event', () => ({ listen: tauri.listen }));

import { useTauriEvent } from './useTauriEvent';

/** Stands in for Tauri's event bus: tracks which listeners are active, and can deliver a payload to them. */
function fakeBus() {
  const active = new Set<(e: { payload: unknown }) => void>();
  tauri.listen.mockImplementation(async (_name: string, handler: (e: { payload: unknown }) => void) => {
    active.add(handler);
    return () => { active.delete(handler); };
  });
  return { active, emit: (payload: unknown) => active.forEach((h) => h({ payload })) };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function Probe({ on, name = 'thing' }: { on: (p: unknown) => void; name?: string }) {
  useTauriEvent<unknown>(name, on);
  return null;
}

beforeEach(() => { tauri.inside = true; tauri.listen.mockReset(); });
afterEach(cleanup);

describe('useTauriEvent', () => {
  it('under StrictMode ends with exactly one listener, and a payload is delivered once', async () => {
    const bus = fakeBus();
    const on = vi.fn();
    render(<StrictMode><Probe on={on} /></StrictMode>);
    await flush();
    expect(bus.active.size).toBe(1);
    bus.emit('hello');
    expect(on).toHaveBeenCalledTimes(1);
    expect(on).toHaveBeenCalledWith('hello');
  });

  it('stops listening when the component unmounts', async () => {
    const bus = fakeBus();
    const { unmount } = render(<StrictMode><Probe on={vi.fn()} /></StrictMode>);
    await flush();
    unmount();
    expect(bus.active.size).toBe(0);
  });

  it('drops a listener that registers after the component already unmounted', async () => {
    const bus = fakeBus();
    const { unmount } = render(<Probe on={vi.fn()} />);
    unmount(); // before the async listen() has resolved
    await flush();
    expect(bus.active.size).toBe(0);
  });

  it('calls the newest callback without listening again', async () => {
    const bus = fakeBus();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<Probe on={first} />);
    await flush();
    rerender(<Probe on={second} />);
    await flush();
    bus.emit(1);
    expect(tauri.listen).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(1);
  });

  it('listens for the new event when the name changes, and lets go of the old one', async () => {
    const bus = fakeBus();
    const { rerender } = render(<Probe on={vi.fn()} name="a" />);
    await flush();
    rerender(<Probe on={vi.fn()} name="b" />);
    await flush();
    expect(tauri.listen.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
    expect(bus.active.size).toBe(1);
  });

  it('does nothing outside the desktop app', async () => {
    tauri.inside = false;
    render(<Probe on={vi.fn()} />);
    await flush();
    expect(tauri.listen).not.toHaveBeenCalled();
  });

  it('logs and keeps going when listening fails', async () => {
    tauri.listen.mockRejectedValue(new Error('no bus'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Probe on={vi.fn()} />);
    await flush();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
