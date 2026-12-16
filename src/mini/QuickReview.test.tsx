// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { miniClose } from './native';
import { MainNotReady, type HelloData, type MiniCard, type Requester } from '../lib/miniProtocol';

vi.mock('../lib/sounds', () => ({ playSound: vi.fn(), setSoundConfig: vi.fn() }));
vi.mock('./speech', () => ({ configureSpeech: vi.fn(), say: vi.fn(() => Promise.resolve(null)) }));
vi.mock('./native', () => ({ miniClose: vi.fn(), openMain: vi.fn() }));

import { QuickReview } from './QuickReview';

const card = (n: number): MiniCard => ({
  id: `v:v5-${n}`, front: `front ${n}`, word: `word ${n}`, reading: `reading ${n}`, meaning: `meaning ${n}`, speak: `word ${n}`,
  due: '2026-12-14T00:00:00.000Z', intervals: { 1: '1m', 2: '10m', 3: '3d', 4: '9d' },
});

const hello: HelloData = {
  lang: 'ja', ttsLocale: 'ja-JP', dueTotal: 2, due: [card(1), card(2)],
  settings: { audioSource: 'system', voices: {}, sounds: false, soundVolume: 0.5 },
};

function open(failing: Record<string, Error> = {}, greeting: HelloData = hello) {
  const requester: Requester = {
    request: vi.fn((body: { kind: string }) => (failing[body.kind] ? Promise.reject(failing[body.kind]) : Promise.resolve(body.kind === 'hello' ? greeting : { intervals: hello.due[0].intervals }))) as unknown as Requester['request'],
    dispose: vi.fn(),
  };
  render(<QuickReview connect={() => Promise.resolve(requester)} />);
  return screen.findByRole('button', { name: /Show answer/ });
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('Quick review keyboard focus', () => {
  it('focuses Show answer when the window opens', async () => {
    const show = await open();
    expect(document.activeElement).toBe(show);
  });

  it('moves focus to the first grade button once the answer is shown', async () => {
    const show = await open();
    fireEvent.click(show);
    const again = await screen.findByRole('button', { name: /Again/ });
    expect(document.activeElement).toBe(again);
  });

  it('focuses Show answer again on the next card after a rating', async () => {
    fireEvent.click(await open());
    fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
    const show = await screen.findByRole('button', { name: /Show answer/ });
    expect(document.activeElement).toBe(show);
  });

  it('keeps focus on a grade button while a rating is being saved and after it fails', async () => {
    const reject = open({ rate: new Error('main window said no') });
    fireEvent.click(await reject);
    const again = await screen.findByRole('button', { name: /Again/ });
    fireEvent.click(again);
    // A disabled button would lose focus to the body in a real browser, so busy must not use the disabled attribute.
    expect(again.hasAttribute('disabled')).toBe(false);
    expect(again.getAttribute('aria-disabled')).toBe('true');
    await screen.findByText('main window said no');
    expect(again.getAttribute('aria-disabled')).not.toBe('true');
    expect(document.activeElement).toBe(again);
  });

  it('announces the grade intervals in words when the answer is shown', async () => {
    const status = async () => (await screen.findAllByRole('status')).map((n) => n.textContent).join(' ');
    fireEvent.click(await open());
    await screen.findByRole('group', { name: 'How well did you remember it?' });
    expect(await status()).toBe('Again 1 minute, Hard 10 minutes, Good 3 days, Easy 9 days');
  });

  it('does not rate the card when Enter is held on a grade button', async () => {
    fireEvent.click(await open());
    const again = await screen.findByRole('button', { name: /Again/ });
    expect(fireEvent.keyDown(again, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(again, { key: 'Enter' })).toBe(true);
  });
});

describe('Quick review done screen', () => {
  it('stays open until the user acts or the window closes itself', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      for (let i = 0; i < 2; i++) {
        fireEvent.click(await (i === 0 ? open() : screen.findByRole('button', { name: /Show answer/ })));
        fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
      }
      await screen.findByText('2 cards reviewed');
      vi.advanceTimersByTime(60_000);
      expect(miniClose).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Quick review done screen focus', () => {
  it('focuses Keep going in kotoba when more cards are due', async () => {
    fireEvent.click(await open({}, { ...hello, dueTotal: 5 }));
    fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Show answer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
    const keepGoing = await screen.findByRole('button', { name: 'Keep going in kotoba' });
    expect(document.activeElement).toBe(keepGoing);
    const described = (keepGoing.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['2 cards reviewed', '3 more due in kotoba.']);
  });
});

type Body = { kind: string; grade?: number };

/** Opens the review with a main window whose answer to each request kind is decided by the test. */
async function openWith(answer: (body: Body) => Promise<unknown>) {
  const request = vi.fn(answer);
  const requester = { request, dispose: vi.fn() } as unknown as Requester;
  render(<QuickReview connect={() => Promise.resolve(requester)} />);
  await screen.findByRole('button', { name: /Show answer/ });
  const rated = () => request.mock.calls.filter(([b]) => b.kind === 'rate').map(([b]) => b.grade);
  return { rated };
}
const pressKey = (key: string) => fireEvent.keyDown(document.body, { key });
const greet = (body: Body) => (body.kind === 'hello' ? Promise.resolve(hello) : Promise.resolve({ intervals: hello.due[0].intervals }));

describe('Quick review rating guard', () => {
  it('sends one rating when two grade buttons are clicked before the first is saved', async () => {
    const { rated } = await openWith((b) => (b.kind === 'rate' ? new Promise(() => {}) : greet(b)));
    fireEvent.click(await screen.findByRole('button', { name: /Show answer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Easy/ }));
    expect(rated()).toEqual([3]);
  });

  it('sends one rating when two number keys are pressed before the first is saved', async () => {
    const { rated } = await openWith((b) => (b.kind === 'rate' ? new Promise(() => {}) : greet(b)));
    pressKey(' ');
    await screen.findByRole('group', { name: 'How well did you remember it?' });
    pressKey('1');
    pressKey('4');
    expect(rated()).toEqual([1]);
  });
});

describe('Quick review keyboard', () => {
  it.each([[' '], ['Enter']])('shows the answer when %j is pressed', async (key) => {
    await openWith(greet);
    pressKey(key);
    expect(await screen.findByText('meaning 1')).toBeTruthy();
  });

  it('ignores the number keys until the answer is shown', async () => {
    const { rated } = await openWith(greet);
    pressKey('3');
    expect(screen.queryByText('meaning 1')).toBeNull();
    expect(rated()).toEqual([]);
  });

  it.each([['1', 1], ['2', 2], ['3', 3], ['4', 4]])('rates the card with grade %s when the key is pressed after the reveal', async (key, grade) => {
    const { rated } = await openWith(greet);
    pressKey(' ');
    await screen.findByRole('group', { name: 'How well did you remember it?' });
    pressKey(key);
    await screen.findByText('front 2');
    expect(rated()).toEqual([grade]);
  });

  it.each([['0'], ['5'], ['a']])('does not rate on the key %j', async (key) => {
    const { rated } = await openWith(greet);
    pressKey(' ');
    await screen.findByRole('group', { name: 'How well did you remember it?' });
    pressKey(key);
    expect(rated()).toEqual([]);
  });
});

describe('Quick review rating problems', () => {
  it('says the rating was not saved when the main window was slow and the card is still due', async () => {
    const { rated } = await openWith((b) => (b.kind === 'rate' ? Promise.reject(new MainNotReady()) : greet(b)));
    fireEvent.click(await screen.findByRole('button', { name: /Show answer/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('kotoba was slow to answer and this rating was not saved. Try again.');
    expect(screen.getByText('front 1')).toBeTruthy();
    expect(rated()).toEqual([3]);
  });

  it('says the rating may not be saved when the main window stays silent', async () => {
    // Each clock read jumps 5 s so the wait for the main window gives up at once instead of polling for real seconds.
    let t = 0;
    const now = vi.spyOn(Date, 'now').mockImplementation(() => (t += 5000));
    let silent = false;
    try {
      await openWith((b) => {
        if (b.kind === 'rate') silent = true;
        return silent ? Promise.reject(new MainNotReady()) : greet(b);
      });
      fireEvent.click(await screen.findByRole('button', { name: /Show answer/ }));
      fireEvent.click(await screen.findByRole('button', { name: /Good/ }));
      expect((await screen.findByRole('alert')).textContent).toBe('kotoba did not answer, so this rating may not be saved. Try again.');
    } finally {
      now.mockRestore();
    }
  });
});
