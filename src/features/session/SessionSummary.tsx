import { useApp, useLang } from '../../lib/store';
import { ArrowRight, Info, SealCheck } from '../../components/icons';
import { MotionButton } from '../../components/motion';
import { useStudyCounts } from '../flashcards/queue';
import { enabledDeckIds, keepSchedule } from '../../lib/customDecks';
import { currentStage } from '../path/currentStage';
import type { LangProgress } from '../../lib/types';
import { STEPS, reviewsDueTomorrow, skipNote, summarize, type SessionState } from './session';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The end of the session: what was done, how it went, and what comes next. Calm, short, kind. */
export function SessionSummary({ session }: { session: SessionState }) {
  const { state, nav } = useApp();
  const { lang, progress } = useLang();
  const s = summarize(session);
  // Counted like Today: built-in decks plus own decks that are on, without loading the deck file.
  const queue = useStudyCounts();
  const waiting = queue.due + queue.fresh;
  const tomorrow = reviewsDueTomorrow(studiedCards(progress)) - queue.due;
  const stage = currentStage(lang.path, progress, state);
  const notes = STEPS.flatMap((step) => { const r = session.skipped[step]; return r ? [skipNote(step, r)] : []; });

  return (
    <div className="session-summary">
      <div className="summary-head">
        <span className="summary-seal" aria-hidden="true"><SealCheck /></span>
        <div>
          <h2>Today's session is done</h2>
          <p className="muted">{s.encouragement}</p>
        </div>
      </div>

      <div className="summary-grid">
        <div>
          <h3>What you did</h3>
          {s.done.length ? <ul className="quiet-list">{s.done.map((d) => <li key={d}>{d}</li>)}</ul> : <p className="muted">Nothing to answer this time.</p>}
        </div>
        {s.accuracy !== null && (
          <div>
            <h3>How it went</h3>
            <p className="big">{s.accuracy}%<span className="muted small"> right</span></p>
            <ul className="quiet-list">{s.details.map((d) => <li key={d}>{d}</li>)}</ul>
          </div>
        )}
      </div>

      {notes.length > 0 && (
        <ul className="summary-notes">
          {notes.map((n) => (
            <li key={n.text} className="quiet-line">
              <Info />
              <span>{n.text}</span>
              {n.fix === 'audio' && <MotionButton className="btn small" onClick={() => nav('settings', { settingsTab: 'sound' })}>Audio settings</MotionButton>}
              {n.fix === 'speech' && <MotionButton className="btn small" onClick={() => nav('pronunciation')}>Set up the speech check</MotionButton>}
            </li>
          ))}
        </ul>
      )}

      <div className="ruled">
        <h3>What's next</h3>
        <ul className="quiet-list">
          {waiting > 0 && <li>{plural(waiting, 'card is', 'cards are')} still waiting on Flashcards.</li>}
          <li>{tomorrow > 0 ? `About ${plural(tomorrow, 'review')} tomorrow. A few minutes a day is plenty.` : 'Nothing is due tomorrow yet. New cards will be ready.'}</li>
          <li>Next on your path: {stage.title}</li>
        </ul>
        <div className="row">
          <MotionButton className="btn primary" onClick={() => nav('dashboard')} autoFocus>Back to Today<ArrowRight /></MotionButton>
          {waiting > 0 && <MotionButton className="btn" onClick={() => nav('flashcards')}>Keep going with cards</MotionButton>}
          <MotionButton className="btn ghost" onClick={() => nav('shadowing')}>Try shadowing</MotionButton>
        </div>
      </div>
    </div>
  );
}

/** Schedules that count as reviews: built-in cards and own cards of decks that are on. */
function studiedCards(p: LangProgress): LangProgress['cards'] {
  if (!p.decks?.length) return p.cards;
  const on = enabledDeckIds(p.decks);
  return Object.fromEntries(Object.entries(p.cards).filter(([id]) => keepSchedule(id, on)));
}
