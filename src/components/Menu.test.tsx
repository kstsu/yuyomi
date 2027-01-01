// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuSections, sectionOf } from '../lib/nav';
import type { MenuLabels } from '../lib/types';
import { Menu } from './Menu';

afterEach(cleanup);

const SECTIONS = menuSections([{ id: 'ja-kana', label: 'Kana trainer' }]);

function open(page = 'dashboard', labels: MenuLabels = 'characters') {
  const onOpen = vi.fn();
  render(
    <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}>
      <Menu sections={SECTIONS} active={sectionOf(SECTIONS, page)} page={page} langId="ja" labels={labels} onOpen={onOpen} />
    </LazyMotion></MotionConfig>,
  );
  const user = userEvent.setup();
  return { onOpen, user, show: () => user.click(screen.getByRole('button', { name: 'Menu' })) };
}
const area = (name: string) => screen.getByRole('button', { name });

describe('Menu', () => {
  it('shows one character per area, named in English for screen readers', async () => {
    const { show } = open();
    expect(screen.queryByRole('navigation')).toBeNull();
    await show();
    expect(area('Study').textContent).toBe('学');
    expect(area('Today').getAttribute('aria-current')).toBe('page');
    expect(within(screen.getByRole('navigation')).getAllByRole('button')).toHaveLength(8);
  });

  it('shows English words when that is the setting', async () => {
    const { show } = open('dashboard', 'english');
    await show();
    expect(area('Study').textContent).toBe('Study');
    expect(document.querySelector('.menu-glyph')).toBeNull();
  });

  it('opens an area with one page right away', async () => {
    const { show, user, onOpen } = open();
    await show();
    await user.click(area('Listen'));
    expect(onOpen).toHaveBeenCalledWith('listening');
    await waitFor(() => expect(screen.queryByRole('navigation')).toBeNull());
  });

  it('lists the pages of an area with several, then opens the one you pick', async () => {
    const { show, user, onOpen } = open();
    await show();
    await user.click(area('Study'));
    expect(onOpen).not.toHaveBeenCalled();
    expect(area('Study').getAttribute('aria-expanded')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Kana trainer' }));
    expect(onOpen).toHaveBeenCalledWith('ja-kana');
  });

  it('starts with the current area open and the current page marked', async () => {
    const { show } = open('vocab');
    await show();
    expect(screen.getByRole('button', { name: 'Vocabulary' }).getAttribute('aria-current')).toBe('page');
  });

  it('does not list the learning path, and its area does not claim to be that page', async () => {
    const { show } = open('path');
    await show();
    expect(screen.queryByRole('button', { name: 'Learning path' })).toBeNull();
    expect(area('Today').getAttribute('aria-current')).toBe('true');
  });

  it('moves with the arrow keys and closes with Esc, back on its button', async () => {
    const { show, user } = open();
    await show();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(area('Today'));
    await user.keyboard('{ArrowDown}{Enter}{ArrowRight}');
    expect(document.activeElement?.textContent).toBe('Flashcards');
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(area('Study'));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Menu' }));
  });

  it('keeps plain keys from reaching the page, where 1 to 4 rate a flashcard', async () => {
    const { show, user } = open();
    const onKey = vi.fn();
    window.addEventListener('keydown', onKey);
    await show();
    await user.keyboard('{ArrowDown}3');
    window.removeEventListener('keydown', onKey);
    expect(onKey).not.toHaveBeenCalled();
  });
});
