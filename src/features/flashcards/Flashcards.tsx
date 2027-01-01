import { useCallback, useMemo, useReducer, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { buildQueue, unseenInDeck } from './queue';
import { ArrowClockwise, ArrowLeft, ArrowRight, BookOpenText, GearSix, WarningCircle } from '../../components/icons';
import { LineSkeleton } from '../../components/common';
import { MotionButton } from '../../components/motion';
import { Select } from '../../components/Select';
import { useStudySource } from '../../lib/useDecks';
import { CardReview } from './CardReview';
import { currentCard, reviewReducer, startRun, type ReviewAction, type ReviewRun } from './review';

type RunState = ReviewRun | null;
type RunAction = ReviewAction | { type: 'start'; run: ReviewRun } | { type: 'stop' };

function runReducer(run: RunState, a: RunAction): RunState {
  if (a.type === 'start') return a.run;
  if (a.type === 'stop' || !run) return null;
  return reviewReducer(run, a);
}

export function Flashcards() {
  const { state, nav } = useApp();
  const { lang, progress } = useLang();
  const study = useStudySource();
  const [picked, setPicked] = useState('all');
  // A deck that was deleted or turned off since it was picked falls back to all decks.
  const deck = study.decks.some((d) => d.id === picked) ? picked : 'all';
  // The session's queue is a snapshot taken when it starts (see review.ts).
  const [session, dispatch] = useReducer(runReducer, null);

  const mk = useCallback(() => buildQueue(study.decks, deck, progress, state.settings.level, state.settings.newPerDay), [study.decks, deck, progress, state.settings.level, state.settings.newPerDay]);
  const preview = useMemo(() => mk(), [mk]);

  const start = () => {
    const q = mk();
    dispatch({ type: 'start', run: startRun(q.due, q.newCards) });
  };

  const id = session ? currentCard(session) : undefined;
  const content = id ? study.cardView(id) : null;

  if (!session) {
    const nothing = !preview.due.length && !preview.newCards.length;
    const waiting = nothing ? unseenInDeck(study.decks, deck, progress, state.settings.level) : 0;
    const waitingLabel = study.decks.find((d) => d.id === deck)?.label ?? '';
    const deckPicker = study.decks.length > 1 && (
      <Select value={deck} onChange={setPicked} aria-label="Deck" options={[
        { value: 'all', label: study.decks.length > lang.decks.length ? 'All decks' : `All (${study.decks.map((d) => d.label).join(' and ')})` },
        ...study.decks.map((d) => ({ value: d.id, label: `${d.label} only` })),
      ]} />
    );
    const due = preview.due.length, fresh = preview.newCards.length;
    return (
      <section className="hero-page">
        {study.error && (
          <div className="banner error" role="alert">
            <WarningCircle />
            <span className="banner-body">Your own decks could not be loaded, so only the built-in cards are here. {study.error}</span>
            <MotionButton className="btn small" onClick={study.retry}><ArrowClockwise />Try again</MotionButton>
          </div>
        )}
        {study.loading ? <LineSkeleton lines={3} label="Loading your decks" /> : nothing ? (
          <div className="hero">
            <h1>{waiting ? "Today's new cards are done" : 'You are all caught up'}</h1>
            <p>{waiting
              ? `${waitingLabel} has ${waiting.toLocaleString('en-US')} new ${waiting === 1 ? 'card' : 'cards'} waiting. Come back tomorrow, or allow more new cards per day.`
              : 'No cards are waiting. Come back tomorrow, add words from Vocabulary, or allow more new cards per day.'}</p>
            {deckPicker}
            <div className="row center">
              <MotionButton className="btn" onClick={() => nav('vocab')}><BookOpenText />Add words</MotionButton>
              <MotionButton className="btn" onClick={() => nav('settings', { settingsTab: 'goals' })}><GearSix />New cards per day</MotionButton>
            </div>
          </div>
        ) : (
          <div className="hero">
            <h1>{[due ? `${due} ${due === 1 ? 'review' : 'reviews'}` : '', fresh ? `${fresh} new ${fresh === 1 ? 'card' : 'cards'}` : ''].filter(Boolean).join(' and ')}</h1>
            <p>A card comes back right before you would forget it. <span>Choose Again if you forgot it and Good if you remembered.</span></p>
            {deckPicker}
            <MotionButton className="btn primary large" onClick={start}>Start<ArrowRight /></MotionButton>
            <p className="shortcut-hint"><kbd>Space</kbd> shows the answer, <kbd>1</kbd> to <kbd>4</kbd> rate the card</p>
          </div>
        )}
      </section>
    );
  }

  if (!content) {
    return (
      <section className="hero-page">
        <div className="hero">
          <h1>Session complete</h1>
          <p>You rated {session.rated} {session.rated === 1 ? 'card' : 'cards'}. The next reviews will be ready tomorrow.</p>
          <MotionButton className="btn" onClick={() => dispatch({ type: 'stop' })}><ArrowLeft />Back to flashcards</MotionButton>
        </div>
      </section>
    );
  }

  return (
    <section>
      <h1 className="sr-only">Flashcards</h1>
      <CardReview run={session} dispatch={dispatch} cardView={study.cardView} />
    </section>
  );
}
