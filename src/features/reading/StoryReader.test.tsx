// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toRomaji } from 'wanakana';
import type { LangProgress, Vocab } from '../../lib/types';
import type { Story } from './stories';

const VOCAB: Vocab[] = vi.hoisted(() => [
  { id: 'v5-713', w: '私', r: 'わたし', m: 'I, myself', level: 5 },
  { id: 'v5-11', w: '朝', r: 'あさ', m: 'morning', level: 5 },
  { id: 'v5-104', w: '起きる', r: 'おきる', m: 'to get up', level: 5 },
]);

const STORY: Story = {
  id: 'ja-test', level: 5, en: 'My morning',
  title: [{ t: '私', v: 'v5-713', r: 'わたし' }, { t: 'の' }, { t: '朝', v: 'v5-11', r: 'あさ' }],
  sentences: [
    { s: '私は起きます。', en: 'I get up.', tokens: [{ t: '私', v: 'v5-713', r: 'わたし' }, { t: 'は' }, { t: '起きます', v: 'v5-104', r: 'おきます' }, { t: '。' }] },
    { s: '朝です。', en: 'It is morning.', tokens: [{ t: '朝', v: 'v5-11', r: 'あさ' }, { t: 'です' }, { t: '。' }] },
  ],
};

const h = vi.hoisted(() => ({
  progress: null as unknown as LangProgress,
  listeners: new Set<() => void>(),
  speak: vi.fn<(text: string, key?: string) => Promise<void>>(),
  nav: vi.fn(),
}));

vi.mock('../../lib/tts', () => ({
  speakAndWait: h.speak,
  stopPlayback: vi.fn(),
  PlayCancelled: class PlayCancelled extends Error {},
}));
vi.mock('../../lib/sounds', () => ({ playSound: vi.fn() }));
vi.mock('../../components/VoiceCheck', () => ({ VoiceCheck: () => null }));
vi.mock('../../lib/store', async () => {
  const React = await import('react');
  const lang = {
    id: 'ja', name: 'Japanese', vocab: VOCAB, romanize: (r: string) => toRomaji(r),
    cardView: (id: string) => { const v = VOCAB.find((x) => `v:${x.id}` === id); return v ? { speak: v.r, speakKey: v.w } : null; },
    decks: [{ id: 'vocab', label: 'Vocabulary', cardIds: () => VOCAB.map((v) => `v:${v.id}`) }],
  };
  return {
    useApp: () => ({ state: { settings: { showFurigana: true, showRomaji: false, level: 'beginner' } }, nav: h.nav }),
    useLang: () => {
      const [, force] = React.useReducer((n: number) => n + 1, 0);
      React.useEffect(() => { h.listeners.add(force); return () => { h.listeners.delete(force); }; }, []);
      return {
        lang, progress: h.progress,
        updateProgress: (fn: (p: LangProgress) => LangProgress) => { h.progress = fn(h.progress); h.listeners.forEach((l) => l()); },
      };
    },
  };
});

import { StoryReader } from './StoryReader';
import { emptyProgress } from '../../lib/defaults';
import { dayKey } from '../../lib/dates';

beforeEach(() => {
  h.progress = emptyProgress();
  h.speak.mockReset().mockResolvedValue(undefined);
  h.nav.mockReset();
});
afterEach(() => cleanup());

/** The word button in the story text whose written form (furigana left out) is `text`. */
function word(text: string): HTMLElement {
  const written = (el: Element) => [...el.childNodes].map((n) => (n instanceof HTMLElement && n.tagName === 'RUBY' ? n.firstChild?.textContent ?? '' : n.textContent)).join('');
  const found = [...document.querySelectorAll<HTMLElement>('.story-text .story-word')].find((b) => written(b) === text);
  if (!found) throw new Error(`no word ${text}`);
  return found;
}

describe('StoryReader words', () => {
  it('shows a word beside the story with Enter, keeps focus in the story, and closes it with Enter again', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    const side = document.querySelector('.word-side')!;
    expect(side.textContent).toContain('Pick a word');
    const w = word('起きます');
    w.focus();
    await user.keyboard('{Enter}');
    expect(side.textContent).toContain('to get up');
    expect(side.textContent).toContain('JLPT N5');
    expect(side.textContent).toContain('In this story: 起きます');
    expect(w.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(w);
    await user.keyboard('{Enter}');
    expect(side.textContent).toContain('Pick a word');
    expect(w.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the newly picked word instead of the last one', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    await user.click(word('起きます'));
    await user.click(word('朝'));
    const side = document.querySelector('.word-side')!;
    expect(side.textContent).toContain('morning');
    expect(side.textContent).not.toContain('to get up');
    expect(document.querySelectorAll('.story-word[aria-pressed=true]')).toHaveLength(1);
  });

  it('adds the word to the cards through the shared add-card path', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    await user.click(word('朝'));
    await user.click(await screen.findByRole('button', { name: 'Add to my cards' }));
    expect(h.progress.cards['v:v5-11']).toMatchObject({ reps: 0, state: 0 });
    expect(screen.getByRole('status').textContent).toContain('Added to your cards');
    expect(screen.queryByRole('button', { name: 'Add to my cards' })).toBeNull();
  });
});

describe('StoryReader reading aids', () => {
  it('shows furigana by default (from settings) and hides them with the toggle', async () => {
    const user = userEvent.setup();
    const { container } = render(<StoryReader story={STORY} onBack={() => {}} />);
    expect(container.querySelector('.story-text rt')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: /Furigana/ }));
    expect(container.querySelector('.story-text rt')).toBeNull();
  });

  it('shows romaji only when turned on', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    expect(screen.queryByText('watashi wa okimasu.')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Romaji/ }));
    expect(screen.getByText('watashi wa okimasu.')).toBeTruthy();
  });

  it('hides each translation until asked for', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    expect(screen.queryByText('I get up.')).toBeNull();
    const toggle = screen.getAllByRole('button', { name: 'Show translation' })[0]!;
    await user.click(toggle);
    expect(screen.getByText('I get up.')).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByText('It is morning.')).toBeNull();
  });
});

describe('StoryReader audio', () => {
  it('plays the whole story sentence by sentence, from kana, with the sentence as recording key', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    await user.click(screen.getByRole('button', { name: /Play the story/ }));
    await waitFor(() => expect(h.speak).toHaveBeenCalledTimes(2));
    expect(h.speak.mock.calls.map((c) => c.slice(0, 2))).toEqual([['わたしはおきます。', '私は起きます。'], ['あさです。', '朝です。']]);
  });

  it('says so, with a way to the audio settings, when no voice can play', async () => {
    h.speak.mockRejectedValue(new Error('No audio available'));
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Play sentence 1' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('No audio available');
    await user.click(screen.getByRole('button', { name: 'Audio settings' }));
    expect(h.nav).toHaveBeenCalledWith('settings', { settingsTab: 'sound' });
  });
});

describe('StoryReader finishing', () => {
  it('marks the story read today, counts it in the study record and shows a quiet line', async () => {
    const user = userEvent.setup();
    render(<StoryReader story={STORY} onBack={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'I finished this story' }));
    expect(h.progress.read).toEqual({ 'ja-test': dayKey() });
    expect(h.progress.activity[dayKey()]!.reading).toBe(1);
    expect(screen.getByText(/Story finished/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I finished this story' })).toBeNull();
  });
});
