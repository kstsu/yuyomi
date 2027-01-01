import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayKey } from '../../lib/dates';
import { Rating } from '../../lib/srs';
import { panelCopy } from './panelCopy';
import { createSession, sessionReducer, type SessionState } from './session';
import { forgetSession, recalledSession, rememberSession, sessionKey } from './sessionMemory';

const session = (due: string[] = ['d1']): SessionState => createSession({
  due, newCards: [], sessionWords: [], listenPool: [{ audio: 'a', display: 'a', reading: 'a', answer: 'A' }], sentences: [], rng: () => 0,
});

describe('the Study now block on Today', () => {
  it('says how long the session takes and what is in it', () => {
    expect(panelCopy(8, 5, null)).toEqual({
      title: 'About 4 minutes', lines: ['8 reviews and 5 new cards', 'One listening question and a sentence to say'],
      button: 'Study now', action: 'session',
    });
    expect(panelCopy(1, 0, null)).toMatchObject({ title: 'About 2 minutes', lines: ['1 review', 'One listening question and a sentence to say'] });
  });

  it('is calm about a day with no cards left, and still offers the short round', () => {
    expect(panelCopy(0, 0, null)).toEqual({
      title: 'All caught up', lines: ['No cards are waiting. About 2 minutes:', 'one listening question and a sentence to say'],
      button: 'Study now', action: 'session',
    });
  });

  it('offers to continue an unfinished session', () => {
    const started = sessionReducer(session(['d1', 'd2']), { type: 'card', action: { type: 'rated', id: 'd1', grade: Rating.Good } });
    expect(panelCopy(1, 0, started)).toMatchObject({ button: 'Continue session', lines: ['You stopped at cards. Everything so far is saved.'] });
  });

  it('does not say "continue" for a session that was opened but not touched', () => {
    expect(panelCopy(1, 0, session()).button).toBe('Study now');
  });

  it('after the session, suggests shadowing when nothing is waiting, or a little more when cards are', () => {
    const done = { ...session(), step: 'summary' as const };
    expect(panelCopy(0, 0, done)).toMatchObject({ title: 'Done for today', button: 'Try shadowing', action: 'shadowing' });
    expect(panelCopy(2, 1, done)).toMatchObject({ button: 'Study a little more', action: 'session', lines: ['Nice work. 3 more cards are ready if you want them.'] });
  });
});

describe('remembering the session while the app runs', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 10, 12, 0)); });
  afterEach(() => { forgetSession(); vi.useRealTimers(); });

  it('keeps one session per language and day', () => {
    const s = session();
    rememberSession(sessionKey('ja', '2026-12-10'), s);
    expect(recalledSession(sessionKey('ja', '2026-12-10'))).toBe(s);
    expect(recalledSession(sessionKey('ko', '2026-12-10'))).toBeNull();
    expect(recalledSession(sessionKey('ja', '2026-12-11'))).toBeNull();
    forgetSession();
    expect(recalledSession(sessionKey('ja', '2026-12-10'))).toBeNull();
  });

  it('does not carry a session over midnight into the new day', () => {
    vi.setSystemTime(new Date(2026, 11, 10, 23, 58));
    const openedAt = sessionKey('ja', dayKey());
    const s = session();
    rememberSession(openedAt, s);
    expect(recalledSession(openedAt)).toBe(s);

    vi.setSystemTime(new Date(2026, 11, 11, 0, 2));
    expect(recalledSession(openedAt)).toBeNull();
    expect(recalledSession(sessionKey('ja', dayKey()))).toBeNull();
    rememberSession(openedAt, { ...s, step: 'summary' });
    expect(recalledSession(sessionKey('ja', dayKey()))).toBeNull();
    expect(recalledSession(openedAt)).toBeNull();
  });
});
