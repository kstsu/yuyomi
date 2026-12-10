import { describe, expect, it } from 'vitest';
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
      button: 'Study now', action: 'session',
      hint: 'About 4 minutes: 8 reviews, 5 new cards, a listening question and a sentence to say.',
    });
    expect(panelCopy(1, 0, null).hint).toBe('About 2 minutes: 1 review, a listening question and a sentence to say.');
  });

  it('is calm about a day with no cards left, and still offers the short round', () => {
    expect(panelCopy(0, 0, null)).toEqual({
      button: 'Study now', action: 'session', lead: 'You are all caught up on cards today.',
      hint: 'About 2 minutes: a listening question and a sentence to say.',
    });
  });

  it('offers to continue an unfinished session', () => {
    const started = sessionReducer(session(['d1', 'd2']), { type: 'card', action: { type: 'rated', id: 'd1', grade: Rating.Good } });
    expect(panelCopy(1, 0, started)).toMatchObject({ button: 'Continue session', hint: 'You stopped at cards. Everything so far is saved.' });
  });

  it('does not say "continue" for a session that was opened but not touched', () => {
    expect(panelCopy(1, 0, session()).button).toBe('Study now');
  });

  it('after the session, suggests shadowing when nothing is waiting, or a little more when cards are', () => {
    const done = { ...session(), step: 'summary' as const };
    expect(panelCopy(0, 0, done)).toMatchObject({ button: 'Try shadowing', action: 'shadowing', lead: 'Today\'s session is done. Nice work.' });
    expect(panelCopy(2, 1, done)).toMatchObject({ button: 'Study a little more', action: 'session', hint: '3 more cards are ready if you want them.' });
  });
});

describe('remembering the session while the app runs', () => {
  it('keeps one session per language and day', () => {
    const s = session();
    rememberSession(sessionKey('ja', '2026-12-10'), s);
    expect(recalledSession(sessionKey('ja', '2026-12-10'))).toBe(s);
    expect(recalledSession(sessionKey('ko', '2026-12-10'))).toBeNull();
    expect(recalledSession(sessionKey('ja', '2026-12-11'))).toBeNull();
    forgetSession();
    expect(recalledSession(sessionKey('ja', '2026-12-10'))).toBeNull();
  });
});
