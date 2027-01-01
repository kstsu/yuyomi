// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudyNowPanel } from './StudyNowPanel';
import { SessionSteps } from './SessionSteps';
import { createSession } from './session';
import { panelCopy } from './panelCopy';

afterEach(cleanup);

const Shell = ({ children }: { children: React.ReactNode }) => (
  <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}>{children}</LazyMotion></MotionConfig>
);

describe('Study now on Today', () => {
  it('says how long it takes, and has one button, described by what is in the session, that opens it', async () => {
    const onOpen = vi.fn();
    render(<Shell><StudyNowPanel copy={panelCopy(3, 2, null)} onOpen={onOpen} /></Shell>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^About \d+ minutes?$/);
    const button = screen.getByRole('button', { name: 'Study now' });
    expect(button).toHaveProperty('className', expect.stringContaining('primary'));
    expect(document.getElementById(button.getAttribute('aria-describedby') ?? '')?.textContent).toContain('3 reviews and 2 new cards');
    await userEvent.click(button);
    expect(onOpen).toHaveBeenCalledWith('session');
  });

  it('says all done kindly and suggests shadowing once the session is over', async () => {
    const onOpen = vi.fn();
    const done = { ...createSession({ due: [], newCards: [], sessionWords: [], listenPool: [], sentences: [], rng: () => 0 }), step: 'summary' as const };
    render(<Shell><StudyNowPanel copy={panelCopy(0, 0, done)} onOpen={onOpen} /></Shell>);
    expect(screen.getByRole('heading', { name: 'Done for today' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try shadowing' }));
    expect(onOpen).toHaveBeenCalledWith('shadowing');
  });
});

describe('session progress', () => {
  it('marks the current step for screen readers and says which were skipped', () => {
    const s = createSession({ due: [], newCards: [], sessionWords: [], listenPool: [{ audio: 'a', display: 'a', reading: 'a', answer: 'A' }], sentences: [], rng: () => 0 });
    render(<SessionSteps session={s} />);
    const items = screen.getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Cards: skippedskipped', 'Listening: now', 'Speaking: next']);
    expect(items[1].getAttribute('aria-current')).toBe('step');
  });
});
