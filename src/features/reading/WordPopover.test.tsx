// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WordPopover } from './WordPopover';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('WordPopover', () => {
  it('is placed again when it grows, and stops watching its size when it closes', () => {
    let notify = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { notify = cb; } observe() {} disconnect = disconnect; });
    const anchor = document.createElement('span');
    anchor.getBoundingClientRect = () => ({ top: 500, bottom: 520, left: 100, right: 140, width: 40, height: 20, x: 100, y: 500, toJSON() {} });
    document.body.append(anchor);
    let height = 100;
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => height });

    const { unmount } = render(<WordPopover anchor={anchor} heading="猫" onClose={() => {}}>meaning</WordPopover>);
    const dialog = screen.getByRole('dialog', { hidden: true });
    expect(dialog.style.top).toBe('526px'); // below the word

    height = 300; // a longer meaning no longer fits below
    act(() => notify());
    expect(dialog.style.top).toBe('194px'); // above the word

    unmount();
    expect(disconnect).toHaveBeenCalled();
    delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
  });
});
