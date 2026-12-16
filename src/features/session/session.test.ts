import { describe, expect, it } from 'vitest';
import { Rating, newCard, review } from '../../lib/srs';
import type { Sentence } from '../../lib/sentences';
import type { ListenItem } from '../listening/quiz';
import {
  SESSION_CARD_CAP, createSession, estimateMinutes, hasProgress, planCards, reviewsDueTomorrow, sessionReducer, skipNote, visibleSteps, wantsCardsOnlyRound, stepStatus, summarize,
  type SessionInputs, type SessionState,
} from './session';

const word = (w: string, m = `meaning of ${w}`): ListenItem => ({ audio: w, display: w, reading: w, answer: m });
const sentence = (text: string, w?: string): Sentence => ({ text, reading: text, audio: text, en: `${text} (en)`, ...(w ? { word: w } : {}) });

const inputs = (over: Partial<SessionInputs> = {}): SessionInputs => ({
  due: ['d1'], newCards: ['n1'], sessionWords: [],
  listenPool: [word('ねこ'), word('いぬ'), word('とり')],
  sentences: [sentence('はい。')],
  rng: () => 0,
  ...over,
});

/** Rates the card that is showing. */
const rateCard = (s: SessionState, grade: typeof Rating.Good | typeof Rating.Again = Rating.Good) =>
  sessionReducer(s, { type: 'card', action: { type: 'rated', id: s.run.queue[s.run.idx], grade } });

describe('planning the cards', () => {
  it('puts due reviews first and fills the rest with new cards', () => {
    expect(planCards(['d1', 'd2'], ['n1', 'n2'], 3)).toEqual({ due: ['d1', 'd2'], newCards: ['n1'], leftOver: 1 });
  });
  it('keeps a big pile of reviews to about 15 minutes', () => {
    const due = Array.from({ length: 200 }, (_, i) => `d${i}`);
    const plan = planCards(due, ['n1']);
    expect(plan.due).toHaveLength(SESSION_CARD_CAP);
    expect(plan.newCards).toEqual([]);
    expect(plan.leftOver).toBe(126);
    expect(estimateMinutes(SESSION_CARD_CAP)).toBeLessThanOrEqual(15);
  });
  it('estimates whole minutes, never zero', () => {
    expect(estimateMinutes(0, false, false)).toBe(1);
    expect(estimateMinutes(12)).toBe(4); // 120 s of cards + 45 s listening + 75 s speaking
  });
});

describe('a Study now session', () => {
  it('runs cards, then listening, then speaking, then the summary', () => {
    let s = createSession(inputs());
    expect(s.step).toBe('cards');
    s = rateCard(rateCard(s));
    expect(s.step).toBe('listen');
    s = sessionReducer(s, { type: 'answered', ok: true });
    s = sessionReducer(s, { type: 'next' });
    expect(s.step).toBe('speak');
    s = sessionReducer(s, { type: 'spoken', score: 70 });
    s = sessionReducer(s, { type: 'spoken', score: 85 });
    expect(s.speakScore).toBe(85);
    s = sessionReducer(s, { type: 'next' });
    expect(s.step).toBe('summary');
    expect(s.skipped).toEqual({});
  });

  it('ignores a skip meant for a step that is already over (an effect firing twice)', () => {
    let s = createSession(inputs({ due: [], newCards: [] }));
    expect(s.step).toBe('listen');
    s = sessionReducer(s, { type: 'skip', reason: 'noAudio', step: 'listen' });
    s = sessionReducer(s, { type: 'skip', reason: 'noAudio', step: 'listen' });
    expect(s.step).toBe('speak');
    expect(s.skipped).toEqual({ cards: 'noCards', listen: 'noAudio' });
  });

  it('starts at listening with a note when nothing is due and no new cards are left', () => {
    const s = createSession(inputs({ due: [], newCards: [] }));
    expect(s.step).toBe('listen');
    expect(s.skipped).toEqual({ cards: 'noCards' });
  });

  it('goes straight to the summary when there is nothing at all to do', () => {
    const s = createSession(inputs({ due: [], newCards: [], listenPool: [], sentences: [] }));
    expect(s.step).toBe('summary');
    expect(s.skipped).toEqual({ cards: 'noCards', listen: 'noContent', speak: 'noContent' });
  });

  it('brings Again cards back before moving on', () => {
    let s = createSession(inputs({ due: ['d1'], newCards: [] }));
    s = rateCard(s, Rating.Again);
    expect(s.step).toBe('cards');
    s = rateCard(s);
    expect(s.step).toBe('listen');
  });

  it('skips a step with the reason, for example when the speech check is not set up', () => {
    let s = createSession(inputs({ due: [], newCards: [] }));
    s = sessionReducer(s, { type: 'skip', reason: 'noAudio' });
    expect(s.step).toBe('speak');
    s = sessionReducer(s, { type: 'skip', reason: 'speechMissing' });
    expect(s.step).toBe('summary');
    expect(s.skipped).toEqual({ cards: 'noCards', listen: 'noAudio', speak: 'speechMissing' });
  });

  it('ignores answers that belong to another step', () => {
    const s = createSession(inputs());
    expect(sessionReducer(s, { type: 'answered', ok: true })).toBe(s);
    expect(sessionReducer(s, { type: 'spoken', score: 90 })).toBe(s);
  });

  it('counts only the first listening answer', () => {
    let s = createSession(inputs({ due: [], newCards: [] }));
    s = sessionReducer(s, { type: 'answered', ok: false });
    expect(sessionReducer(s, { type: 'answered', ok: true }).listenAnswer).toEqual({ ok: false });
  });

  it('picks the listening question and its options with the random source', () => {
    const s = createSession(inputs({ rng: () => 0.5 }));
    expect(s.listen?.item.display).toBe('いぬ');
    expect(s.listen?.options).toHaveLength(3);
    expect(s.listen?.options).toContain('meaning of いぬ');
  });

  it('says a sentence written for one of the session words when there is one', () => {
    const s = createSession(inputs({ sessionWords: ['猫'], sentences: [sentence('はい。'), sentence('猫がいます。', '猫')] }));
    expect(s.speak).toEqual({ text: '猫がいます。', reading: '猫がいます。', meaning: '猫がいます。 (en)', alternatives: ['猫がいます。'] });
  });

  it('continues with the live queue after coming back, keeping what was done', () => {
    let s = createSession(inputs({ due: ['d1', 'd2'], newCards: [] }));
    s = rateCard(s);
    // d2 was reviewed elsewhere meanwhile; one new card is now allowed.
    s = sessionReducer(s, { type: 'refreshCards', plan: { due: [], newCards: ['n9'], leftOver: 0 } });
    expect(s.run.queue).toEqual(['n9']);
    expect(s.run.rated).toBe(1);
    s = rateCard(s);
    expect(s.step).toBe('listen');
    expect(summarize(s).done).toEqual(['Reviewed 1 card', 'Studied 1 new card']);
  });

  it('moves on when coming back to cards that are all done elsewhere', () => {
    let s = createSession(inputs({ due: ['d1', 'd2'], newCards: [] }));
    s = rateCard(s);
    s = sessionReducer(s, { type: 'refreshCards', plan: { due: [], newCards: [], leftOver: 0 } });
    expect(s.step).toBe('listen');
    expect(s.skipped.cards).toBeUndefined();
  });

  it('knows when the learner has done something worth continuing', () => {
    const s = createSession(inputs({ due: [], newCards: [] }));
    expect(hasProgress(s)).toBe(false);
    expect(hasProgress(sessionReducer(s, { type: 'answered', ok: true }))).toBe(true);
    expect(hasProgress(sessionReducer(s, { type: 'skip', reason: 'byUser' }))).toBe(true);
  });

  it('reports each step as done, skipped, current or to do', () => {
    const s = createSession(inputs({ due: [], newCards: [] }));
    expect([stepStatus(s, 'cards'), stepStatus(s, 'listen'), stepStatus(s, 'speak')]).toEqual(['skipped', 'current', 'todo']);
    const done = sessionReducer(sessionReducer(s, { type: 'next' }), { type: 'next' });
    expect(stepStatus(done, 'speak')).toBe('done');
  });
});

describe('the summary', () => {
  it('says what was done and how it went', () => {
    let s = createSession(inputs({ due: ['d1', 'd2'], newCards: ['n1'] }));
    s = rateCard(s);
    s = rateCard(s, Rating.Again);
    s = rateCard(s);
    s = rateCard(s); // d2 again
    s = sessionReducer(s, { type: 'answered', ok: true });
    s = sessionReducer(s, { type: 'next' });
    s = sessionReducer(s, { type: 'spoken', score: 64 });
    const sum = summarize(sessionReducer(s, { type: 'next' }));
    expect(sum.done).toEqual(['Reviewed 2 cards', 'Studied 1 new card', 'Answered a listening question', 'Said a sentence out loud']);
    expect(sum.details).toEqual(['Cards: remembered 3 of 4 (75%)', 'Listening: right', 'Speaking: 64 of 100']);
    expect(sum.accuracy).toBe(80); // 3 cards + 1 listening right, out of 5 answers
    expect(sum.encouragement).toMatch(/remembered most/);
  });

  it('stays kind when little was remembered, and when nothing was answered', () => {
    let s = createSession(inputs({ due: ['d1'], newCards: [] }));
    s = rateCard(s, Rating.Again);
    s = rateCard(s, Rating.Again);
    s = rateCard(s);
    expect(summarize(s).encouragement).toMatch(/Hard days count too/);
    const empty = createSession(inputs({ due: [], newCards: [], listenPool: [], sentences: [] }));
    expect(summarize(empty)).toMatchObject({ done: [], accuracy: null, details: [] });
  });

  it('explains every skip in plain words, with a fix where there is one', () => {
    expect(skipNote('listen', 'noAudio')).toEqual({ text: expect.stringMatching(/no voice/), fix: 'audio' });
    expect(skipNote('speak', 'speechMissing').fix).toBe('speech');
    expect(skipNote('cards', 'byUser').text).toMatch(/wait on Flashcards/);
    expect(skipNote('speak', 'byUser').text).toBe('You skipped speaking.');
    for (const r of ['noCards', 'noContent', 'speechWeb', 'speechUnsupported', 'speechFailed'] as const) {
      expect(skipNote('speak', r).text).not.toMatch(/[–—]/); // no dashes in UI text
    }
  });
});

describe('reviews due tomorrow', () => {
  it('counts cards due by the end of tomorrow', () => {
    const now = new Date(2026, 11, 10, 20, 0);
    const learned = review(newCard(now), Rating.Good, now); // a few minutes away
    const later = { ...learned, due: new Date(2026, 11, 11, 23, 59).toISOString() };
    const far = { ...learned, due: new Date(2026, 11, 12, 0, 1).toISOString() };
    expect(reviewsDueTomorrow({ a: learned, b: later, c: far }, now)).toBe(2);
  });
});

describe('an extra round', () => {
  it('is cards only: after the last card it goes straight to the summary with nothing skipped', () => {
    let s = createSession(inputs({ due: ['d1'], newCards: [], cardsOnly: true }));
    expect(s.step).toBe('cards');
    s = rateCard(s);
    expect(s.step).toBe('summary');
    expect(s.skipped).toEqual({});
    expect(summarize(s).done).toEqual(['Reviewed 1 card']);
  });
  it('keeps listening and speaking in a normal session', () => {
    expect(rateCard(createSession(inputs({ due: ['d1'], newCards: [] }))).step).toBe('listen');
  });
});

/** A finished session, as the page remembers it. */
const finished = (over: Partial<SessionState> = {}): SessionState => ({ ...createSession(inputs({ due: [], newCards: [] })), step: 'summary', skipped: {}, ...over });

describe('what comes after a finished session', () => {
  const listened = { listenAnswer: { ok: true } };
  it('is a cards-only round when listening and speaking were both done', () => {
    expect(wantsCardsOnlyRound(finished({ ...listened, speakScore: 80 }))).toBe(true);
  });
  it('is a cards-only round when the learner skipped them', () => {
    expect(wantsCardsOnlyRound(finished({ skipped: { listen: 'byUser', speak: 'byUser' } }))).toBe(true);
    expect(wantsCardsOnlyRound(finished({ ...listened, skipped: { speak: 'byUser' } }))).toBe(true);
  });
  it('is a full session again when a step was skipped because something is not set up', () => {
    for (const reason of ['noAudio', 'speechMissing', 'speechWeb', 'speechUnsupported', 'speechFailed'] as const) {
      expect(wantsCardsOnlyRound(finished({ ...listened, skipped: { speak: reason } }))).toBe(false);
      expect(wantsCardsOnlyRound(finished({ speakScore: 80, skipped: { listen: reason } }))).toBe(false);
    }
  });
  it('stays cards only after a cards-only round', () => {
    expect(wantsCardsOnlyRound(finished({ cardsOnly: true }))).toBe(true);
  });
});

describe('the steps that are shown', () => {
  it('are all three, or just the cards in a cards-only round', () => {
    expect(visibleSteps(finished())).toEqual(['cards', 'listen', 'speak']);
    expect(visibleSteps(finished({ cardsOnly: true }))).toEqual(['cards']);
  });
});
