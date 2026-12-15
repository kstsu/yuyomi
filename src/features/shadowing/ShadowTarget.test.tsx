// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const playTarget = vi.fn();
vi.mock('../pronunciation/PronParts', () => ({ playTarget: (...a: unknown[]) => playTarget(...a) }));
vi.mock('../../components/common', () => ({ NativeCredit: () => null }));
vi.mock('../../lib/store', () => ({
  useApp: () => ({ state: { settings: { showFurigana: false, showRomaji: false } } }),
  useLang: () => ({ lang: { id: 'ja', romanize: (s: string) => s } }),
}));

import { ShadowTarget } from './ShadowTarget';

afterEach(() => { cleanup(); playTarget.mockClear(); });

const target = { text: 'おはよう', reading: 'おはよう' };
const show = (recording: boolean) => render(
  <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}><ShadowTarget target={target} recording={recording} /></LazyMotion></MotionConfig>,
);

describe('Listen buttons while recording', () => {
  it('play the sentence when not recording', async () => {
    show(false);
    await userEvent.click(screen.getByRole('button', { name: /Listen slowly/ }));
    expect(playTarget).toHaveBeenCalledWith(target, 0.7);
  });

  it('are off while recording, so the microphone cannot hear the app again', async () => {
    show(true);
    const buttons = [screen.getByRole('button', { name: /^Listen$/ }), screen.getByRole('button', { name: /Listen slowly/ })];
    for (const b of buttons) { expect(b).toHaveProperty('disabled', true); await userEvent.click(b); }
    expect(playTarget).not.toHaveBeenCalled();
  });
});
