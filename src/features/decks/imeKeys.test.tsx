// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardForm } from './CardForm';
import { DeckView, type DeckViewActions } from './DeckView';
import { ImportPanel } from './ImportPanel';

afterEach(cleanup);

const show = (ui: ReactNode) => render(<MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}>{ui}</LazyMotion></MotionConfig>);

// Enter and Escape confirm or cancel the characters while kana, kanji or Hangul is being typed.
describe('Decks forms while characters are typed with a system keyboard', () => {
  it('keeps the card form open on Escape, then closes it on the next one', () => {
    const onCancel = vi.fn();
    show(<CardForm title="New card" saveLabel="Add card" busy={false} onSave={vi.fn()} onCancel={onCancel} />);
    const front = screen.getByRole('textbox', { name: /front/i });
    fireEvent.keyDown(front, { key: 'Escape', isComposing: true });
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.keyDown(front, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('keeps the rename form open on Escape', () => {
    const actions: DeckViewActions = { addCard: vi.fn(), updateCard: vi.fn(), deleteCard: vi.fn(), rename: vi.fn(), setEnabled: vi.fn(), deleteDeck: vi.fn(), importFile: vi.fn() };
    show(<DeckView deck={{ id: 'abcd1234', name: 'Verbs', enabled: true, size: 0 }} cards={[]} langId="ja" busy={false} actions={actions} onBack={vi.fn()} />);
    const rename = screen.getByRole<HTMLButtonElement>('button', { name: 'Rename' });
    fireEvent.click(rename);
    const name = screen.getByRole('textbox', { name: 'Deck name' });
    fireEvent.keyDown(name, { key: 'Escape', isComposing: true });
    expect(rename.disabled).toBe(true); // still renaming
    fireEvent.keyDown(name, { key: 'Escape' });
    expect(rename.disabled).toBe(false);
  });

  it('turns the Study checkbox off while a save is running', () => {
    const actions: DeckViewActions = { addCard: vi.fn(), updateCard: vi.fn(), deleteCard: vi.fn(), rename: vi.fn(), setEnabled: vi.fn(), deleteDeck: vi.fn(), importFile: vi.fn() };
    const deck = { id: 'abcd1234', name: 'Verbs', enabled: true, size: 0 };
    show(<DeckView deck={deck} cards={[]} langId="ja" busy actions={actions} onBack={vi.fn()} />);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /study this deck/i }).disabled).toBe(true);
  });

  it('does not start the import on Enter', () => {
    const onImport = vi.fn();
    const preview = { name: 'words.csv', kind: 'text' as const, cards: [{ front: '水', back: 'water' }], total: 1, skipped: 0, shortened: 0, truncated: false, hasMedia: false };
    show(<ImportPanel preview={preview} decks={[]} content={{ decks: {} }} busy={false} onImport={onImport} onCancel={vi.fn()} />);
    const name = screen.getByRole('textbox', { name: 'Name of the new deck' });
    fireEvent.keyDown(name, { key: 'Enter', isComposing: true });
    expect(onImport).not.toHaveBeenCalled();
    fireEvent.keyDown(name, { key: 'Enter' });
    expect(onImport).toHaveBeenCalledWith({ kind: 'new', name: 'words' });
  });
});
