// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vocab } from '../../lib/types';

const VOCAB: Vocab[] = [{ id: 'v5-392', w: '食べる', r: 'たべる', m: 'to eat', level: 5 }];

const store = vi.hoisted(() => ({
  level: 'beginner',
  updateProgress: vi.fn(),
  logActivity: vi.fn(),
  logMistake: vi.fn(),
}));
vi.mock('../../lib/store', () => ({
  useApp: () => ({
    state: { settings: { level: store.level, typingConverter: true, showFurigana: false, showRomaji: false } },
    update: vi.fn(),
  }),
  useLang: () => ({
    lang: { id: 'ja', vocab: VOCAB, vocabFor: () => VOCAB, romanize: (s: string) => s },
    progress: { conjugation: {} },
    updateProgress: store.updateProgress,
    logActivity: store.logActivity,
    logMistake: store.logMistake,
  }),
}));
vi.mock('../../lib/sounds', () => ({ playSound: vi.fn() }));
const engines = vi.hoisted(() => ({ fail: false }));
vi.mock('./engines', async (importOriginal) => {
  const real = await importOriginal<typeof import('./engines')>();
  return {
    loadEngine: (...args: Parameters<typeof real.loadEngine>) =>
      (engines.fail ? Promise.reject(new Error('offline')) : real.loadEngine(...args)),
  };
});

const { ConjugationPage } = await import('./ConjugationPage');

/** The form being asked (the same label also appears in the score list below the card). */
const asked = () => screen.findByText('ます form', { selector: '.conj-form-name' });

const renderPage = () => render(
  <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}><ConjugationPage /></LazyMotion></MotionConfig>,
);

beforeEach(() => {
  store.level = 'beginner';
  engines.fail = false;
  vi.clearAllMocks();
  // The first form of the first step (ます form) and a fixed option order.
  vi.spyOn(Math, 'random').mockReturnValue(0);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ConjugationPage', () => {
  it('asks a form of a word from the list, with multiple choice for beginners', async () => {
    renderPage();
    expect(await asked()).toBeTruthy();
    expect(screen.getByText('食べる')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Pick the ます form' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^た/ }).length).toBeGreaterThanOrEqual(4);
  });

  it('counts a right answer for the heatmap and the form score', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'たべます' }));
    expect(screen.getByRole('status').textContent).toContain('Correct');
    expect(store.logActivity).toHaveBeenCalledWith({ reviews: 1 });
    expect(store.updateProgress).toHaveBeenCalledTimes(1);
    const next = store.updateProgress.mock.calls[0][0]({ conjugation: {} });
    expect(next.conjugation).toEqual({ masu: { seen: 1, correct: 1 } });
    expect(store.logMistake).not.toHaveBeenCalled();
  });

  it('explains the rule after a wrong answer and writes it in the mistakes notebook', async () => {
    renderPage();
    await asked();
    const wrong = screen.getByRole('group', { name: 'Pick the ます form' }).querySelectorAll('button');
    const pick = [...wrong].find((b) => b.textContent !== 'たべます')!;
    await userEvent.click(pick);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Not quite');
    expect(status.textContent).toContain('Ichidan verb: drop る, add ます → 食べます');
    expect(store.logMistake).toHaveBeenCalledWith(expect.objectContaining({ source: 'conjugation', item: '食べる, ます form', answer: '食べます' }));
  });

  it('takes typed romaji through the converter', async () => {
    renderPage();
    await asked();
    await userEvent.click(screen.getByRole('button', { name: 'Type' }));
    const field = screen.getByLabelText<HTMLInputElement>('Type the ます form');
    await userEvent.type(field, 'tabemasu');
    expect(field.value).toBe('たべます');
    await userEvent.type(field, '{Enter}');
    expect(screen.getByRole('status').textContent).toContain('Correct');
  });

  it('starts in typing mode above beginner level', async () => {
    store.level = 'intermediate';
    renderPage();
    expect(await screen.findByLabelText('Type the ます form')).toBeTruthy();
  });

  it('shows a way to try again when the drill cannot load', async () => {
    engines.fail = true;
    renderPage();
    expect(await screen.findByText('The drill could not load')).toBeTruthy();
    engines.fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await asked()).toBeTruthy();
  });
});
