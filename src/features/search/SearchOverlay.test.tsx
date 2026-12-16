// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { toHiragana, toRomaji } from 'wanakana';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LanguageConfig } from '../../languages/types';
import { SearchOverlay } from './SearchOverlay';
import { useFindShortcut } from './useFindShortcut';

const nav = vi.fn();
const LANG = {
  id: 'ja', name: 'Japanese', exams: [{ rank: 5, label: 'N5' }], kanji: [{ k: '水', level: 5, strokes: 4, freq: 1, meanings: ['Water'], on: ['すい'], kun: ['みず'], examples: [] }],
  vocab: [
    { id: 'v5-1', w: '水', r: 'みず', m: 'water', level: 5 },
    { id: 'v5-2', w: '食べる', r: 'たべる', m: 'to eat', level: 5 },
  ],
  grammar: [{ id: 'wa', title: 'は: topic marker', pattern: 'Noun は ...', explanation: '', examples: [], quiz: [] }],
  romanize: toRomaji, toNativeInput: (s: string) => toHiragana(s, { passRomaji: false }),
} as unknown as LanguageConfig;

vi.mock('../../lib/store', () => ({ useApp: () => ({ nav }), useLang: () => ({ lang: LANG }) }));

afterEach(cleanup);
beforeEach(() => {
  nav.mockClear();
  Element.prototype.scrollIntoView = vi.fn(); // jsdom has no layout
});

function open(onClose = vi.fn()) {
  // The app shell the overlay makes inert.
  document.body.innerHTML = '<div class="window"><header class="titlebar"></header><div class="app" id="app"></div></div>';
  const view = render(<MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}><SearchOverlay onClose={onClose} /></LazyMotion></MotionConfig>);
  return { onClose, view };
}
const box = () => screen.getByRole('combobox');

describe('SearchOverlay', () => {
  it('opens as a modal dialog with the box focused and the app behind it inert, but not the title bar', async () => {
    open();
    expect(screen.getByRole('dialog')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(box()));
    expect(document.getElementById('app')!.hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.titlebar')!.hasAttribute('inert')).toBe(false);
  });

  it('shows a hint before anything is typed, and asks for more after one letter', async () => {
    const user = userEvent.setup();
    open();
    await screen.findByText(/Type an English meaning/);
    await user.type(box(), 'w');
    await screen.findByText(/Keep typing/);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('lists results in groups and marks the first as active', async () => {
    const user = userEvent.setup();
    open();
    await user.type(box(), 'water');
    const list = await screen.findByRole('listbox');
    expect(list).toBeTruthy();
    const options = screen.getAllByRole('option');
    expect(options.length).toBeGreaterThanOrEqual(2); // the word and the kanji
    expect(options[0].getAttribute('aria-selected')).toBe('true');
    expect(box().getAttribute('aria-activedescendant')).toBe(options[0].id);
    expect(box().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('group').map((g) => g.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('Vocabulary'), expect.stringContaining('Kanji')]));
  });

  it('moves with the arrow keys, wraps, and opens the chosen result with Enter', async () => {
    const user = userEvent.setup();
    const { onClose } = open();
    await user.type(box(), 'water');
    const options = await screen.findAllByRole('option');
    await user.keyboard('{ArrowDown}');
    expect(options[1].getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(options[options.length - 1].getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(nav).toHaveBeenCalledWith('vocab', { vocabId: 'v5-1' });
    expect(onClose).toHaveBeenCalled();
  });

  it('sends each kind of result to its own page with the item to highlight', async () => {
    const user = userEvent.setup();
    open();
    await user.type(box(), 'water');
    await user.click(await screen.findByRole('option', { name: /^水\s*すい/ }));
    expect(nav).toHaveBeenCalledWith('ja-kanji', { kanji: '水' });
    cleanup();
    open();
    await user.type(box(), 'topic');
    await user.click(await screen.findByRole('option'));
    expect(nav).toHaveBeenLastCalledWith('grammar', { lessonId: 'wa' });
  });

  it('finds by romaji', async () => {
    const user = userEvent.setup();
    open();
    await user.type(box(), 'taberu');
    expect((await screen.findAllByRole('option'))[0].textContent).toContain('食べる');
  });

  it('says so when nothing matches', async () => {
    const user = userEvent.setup();
    open();
    await user.type(box(), 'qqqzzz');
    await screen.findByText(/Nothing matches/);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(box().getAttribute('aria-expanded')).toBe('false');
  });

  it('closes with Escape and gives the app back', async () => {
    const user = userEvent.setup();
    const { onClose, view } = open();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(document.getElementById('app')!.hasAttribute('inert')).toBe(false);
  });

  it.each([
    ['flagged as composing', { isComposing: true }],
    ['sent with keyCode 229', { keyCode: 229 }],
  ])('leaves Enter, Escape and the arrows to the system keyboard while characters are typed (%s)', async (_, ime) => {
    const user = userEvent.setup();
    const { onClose } = open();
    await user.type(box(), 'water');
    const options = await screen.findAllByRole('option');
    const press = (key: string, init: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      act(() => { box().dispatchEvent(e); });
      return e;
    };
    for (const key of ['ArrowDown', 'Enter', 'Escape']) expect(press(key, ime).defaultPrevented).toBe(false);
    expect(options[0].getAttribute('aria-selected')).toBe('true');
    expect(nav).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    // Once the characters are confirmed, the same key works as usual.
    press('Enter');
    expect(nav).toHaveBeenCalledWith('vocab', { vocabId: 'v5-1' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the browser find bar away when Ctrl+F is pressed inside the search', async () => {
    open();
    await waitFor(() => expect(document.activeElement).toBe(box()));
    const e = new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
});

describe('useFindShortcut', () => {
  const press = (init: KeyboardEventInit) => {
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    window.dispatchEvent(e);
    return e;
  };
  it('opens on Ctrl+F and stops the browser find bar', () => {
    const open = vi.fn();
    renderHook(() => useFindShortcut(open));
    const e = press({ key: 'f', ctrlKey: true });
    expect(open).toHaveBeenCalledTimes(1);
    expect(e.defaultPrevented).toBe(true);
  });
  it('ignores other keys and holding the key down', () => {
    const open = vi.fn();
    renderHook(() => useFindShortcut(open));
    expect(press({ key: 'f' }).defaultPrevented).toBe(false);
    expect(press({ key: 'k', ctrlKey: true }).defaultPrevented).toBe(false);
    press({ key: 'f', ctrlKey: true, repeat: true });
    expect(open).not.toHaveBeenCalled();
  });
  it('does not open over another dialog, but still stops the browser find bar', () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    document.body.append(dialog);
    const open = vi.fn();
    renderHook(() => useFindShortcut(open));
    expect(press({ key: 'f', ctrlKey: true }).defaultPrevented).toBe(true);
    expect(open).not.toHaveBeenCalled();
    dialog.remove();
    press({ key: 'f', ctrlKey: true });
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('stops listening when removed', () => {
    const open = vi.fn();
    renderHook(() => useFindShortcut(open)).unmount();
    expect(press({ key: 'f', ctrlKey: true }).defaultPrevented).toBe(false);
  });
});
