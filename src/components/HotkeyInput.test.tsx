// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../desktop/hotkeyStatus', () => ({ pauseHotkeys: vi.fn(async () => {}) }));
const { HotkeyInput } = await import('./HotkeyInput');

afterEach(cleanup);

function Two() {
  const common = { taken: null, registrationError: null, onChange: () => {} };
  return (
    <MotionConfig reducedMotion="never">
      <LazyMotion features={domAnimation}>
        <HotkeyInput {...common} label="Quick review" value="Ctrl+Alt+R" defaultValue="Ctrl+Alt+Q" />
        <HotkeyInput {...common} label="Look up" value="Ctrl+Alt+L" defaultValue="Ctrl+Alt+J" />
      </LazyMotion>
    </MotionConfig>
  );
}

describe('HotkeyInput button names', () => {
  it('gives each Change and Reset button a name that starts with its visible text and names its field', () => {
    render(<Two />);
    for (const field of ['Quick review', 'Look up']) {
      expect(screen.getByRole('button', { name: `Change ${field}` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Reset ${field}` })).toBeTruthy();
    }
  });
});
