// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LangId } from '../../lib/types';

/** The settings the input reads; the switch writes through `update`. */
const app = vi.hoisted(() => ({ typingConverter: true }));
vi.mock('../../lib/store', () => ({
  useApp: () => ({
    state: { settings: { typingConverter: app.typingConverter } },
    update: (fn: (s: { settings: { typingConverter: boolean } }) => { settings: { typingConverter: boolean } }) => {
      app.typingConverter = fn({ settings: { typingConverter: app.typingConverter } }).settings.typingConverter;
    },
  }),
}));

const { TypingInput } = await import('./TypingInput');

function Harness({ lang, expected, initial = '' }: { lang: LangId; expected?: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}>
      <label htmlFor="answer">Answer</label>
      <TypingInput id="answer" lang={lang} expected={expected} value={value} onValueChange={setValue} />
    </LazyMotion></MotionConfig>
  );
}

const field = () => screen.getByLabelText<HTMLInputElement>('Answer');

beforeEach(() => { app.typingConverter = true; });
afterEach(cleanup);

describe('TypingInput', () => {
  it('turns romaji into hiragana as it is typed', async () => {
    render(<Harness lang="ja" />);
    await userEvent.type(field(), 'tabemasu');
    expect(field().value).toBe('たべます');
  });

  it('writes katakana when the answer is in katakana', async () => {
    render(<Harness lang="ja" expected="テレビ" />);
    await userEvent.type(field(), 'terebi');
    expect(field().value).toBe('テレビ');
  });

  it('keeps the caret where typing happens', async () => {
    render(<Harness lang="ja" />);
    await userEvent.type(field(), 'ai');
    field().setSelectionRange(1, 1);
    await userEvent.type(field(), 'ka', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    expect(field().value).toBe('あかい');
    expect(field().selectionStart).toBe(2);
  });

  it('finishes a trailing n when leaving the field', async () => {
    render(<Harness lang="ja" />);
    await userEvent.type(field(), 'hon');
    expect(field().value).toBe('ほn');
    await userEvent.tab();
    expect(field().value).toBe('ほん');
  });

  it.each(['I met John at N5 today', '今日はNHKを見た', 'https://a.b/c'])('leaves %s unchanged when the field loses focus without typing', async (text) => {
    render(<Harness lang="ja" initial={text} />);
    await userEvent.click(field());
    await userEvent.tab();
    expect(field().value).toBe(text);
  });

  it('finishes only the romaji being typed, not Latin text elsewhere', async () => {
    render(<Harness lang="ja" initial="NHK  JR" />);
    await userEvent.type(field(), 'kon', { initialSelectionStart: 4, initialSelectionEnd: 4 });
    expect(field().value).toBe('NHK こn JR');
    await userEvent.tab();
    expect(field().value).toBe('NHK こん JR');
  });

  it('turns romanization into Hangul and backspaces one letter', async () => {
    render(<Harness lang="ko" />);
    await userEvent.type(field(), 'hangeul');
    expect(field().value).toBe('한글');
    await userEvent.type(field(), '{Backspace}');
    expect(field().value).toBe('한그');
  });

  it('leaves text alone while a system keyboard is composing', () => {
    render(<Harness lang="ja" />);
    fireEvent.compositionStart(field());
    fireEvent.change(field(), { target: { value: 'ka' } });
    expect(field().value).toBe('ka');
    fireEvent.compositionEnd(field());
  });

  it('types plain letters with the converter off', async () => {
    app.typingConverter = false;
    render(<Harness lang="ja" />);
    await userEvent.type(field(), 'kana');
    expect(field().value).toBe('kana');
    expect(screen.getByText('Type with your own Japanese keyboard.')).toBeTruthy();
  });

  it('describes the mode to screen readers and offers a quick switch', async () => {
    render(<Harness lang="ko" />);
    const status = document.getElementById(field().getAttribute('aria-describedby') ?? '');
    expect(status?.textContent).toBe('Romanization turns into Hangul as you type.');
    await userEvent.click(screen.getByRole('button', { name: 'Use my own keyboard' }));
    expect(app.typingConverter).toBe(false);
  });

  it('marks the field with its language', () => {
    render(<Harness lang="ko" />);
    expect(field().lang).toBe('ko');
  });
});
