// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { watchLook } from './lookWatch';

/** Let queued mutation records and animation frames run. */
const settle = () => new Promise<void>((r) => setTimeout(r, 60));

describe('watchLook', () => {
  const root = document.documentElement;
  afterEach(() => { root.removeAttribute('data-theme'); root.removeAttribute('style'); root.className = ''; });

  it('does not fire for the theme-morph class toggling around a change', async () => {
    const on = vi.fn();
    const stop = watchLook(root, on);
    root.classList.add('theme-morph');
    await settle();
    root.classList.remove('theme-morph');
    await settle();
    stop();
    expect(on).not.toHaveBeenCalled();
  });

  it('fires once for a theme change with its accent writes and morph class together', async () => {
    const on = vi.fn();
    const stop = watchLook(root, on);
    root.classList.add('theme-morph');
    root.dataset.theme = 'light';
    root.style.setProperty('--color-accent', '#3f63ad');
    root.style.setProperty('--color-accent-soft', '#aabbcc');
    root.style.setProperty('--color-accent-text', '#223344');
    await settle();
    stop();
    expect(on).toHaveBeenCalledTimes(1);
  });

  it('stops firing after it is stopped', async () => {
    const on = vi.fn();
    const stop = watchLook(root, on);
    root.dataset.theme = 'dark';
    stop();
    await settle();
    expect(on).not.toHaveBeenCalled();
  });

  // The canvas calls watchLook, so these are the cases of a theme change reaching it (issue 6).
  it('fires when only the theme is set on the root', async () => {
    const on = vi.fn();
    const stop = watchLook(root, on);
    root.dataset.theme = 'light';
    await settle();
    stop();
    expect(on).toHaveBeenCalledTimes(1);
  });

  it('fires when the theme is removed again (follow the system)', async () => {
    root.dataset.theme = 'dark';
    const on = vi.fn();
    const stop = watchLook(root, on);
    delete root.dataset.theme;
    await settle();
    stop();
    expect(on).toHaveBeenCalledTimes(1);
  });
});
