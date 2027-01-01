// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../../lib/defaults';

vi.mock('../../lib/store', () => {
  const state = defaultState();
  return {
    useApp: () => ({ state, params: { settingsTab: 'backup' }, update: vi.fn() }),
    useLang: () => ({ lang: { id: 'ja', levels: [] } }),
  };
});
for (const m of ['Audio', 'Appearance', 'Sound', 'Desktop', 'Typing']) vi.doMock(`./${m}Settings`, () => ({ [`${m}Settings`]: () => null }));

const { SettingsPage } = await import('./SettingsPage');

const importFile = async (content: unknown) => {
  const { container } = render(<MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}><SettingsPage /></LazyMotion></MotionConfig>);
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!;
  await userEvent.upload(input, new File([JSON.stringify(content)], 'picked.json', { type: 'application/json' }));
};
const replaceButton = () => screen.queryByRole('button', { name: 'Replace my progress' });

afterEach(cleanup);

describe('Import progress', () => {
  it.each([
    ['an unrelated object', { a: 1 }],
    ['an empty object', {}],
    ['a package.json', { name: 'app', version: '1.0.0' }],
    ['settings without any progress', { version: 2, settings: { theme: 'light' } }],
  ])('refuses %s instead of offering to replace the progress', async (_name, content) => {
    await importFile(content);
    expect((await screen.findByRole('alert')).textContent).toContain('This is not a progress file. Your current progress was not changed.');
    expect(replaceButton()).toBeNull();
  });

  it.each([
    ['an exported file', defaultState()],
    ['a file from format 1', { version: 1, cards: {}, kana: {}, grammar: {}, activity: {} }],
  ])('offers to replace the progress with %s', async (_name, content) => {
    await importFile(content);
    await screen.findByText(/This file is valid/);
    expect(replaceButton()).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
