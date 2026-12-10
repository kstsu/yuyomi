import { useCallback, useMemo, useReducer, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { buildQueue } from './queue';
import { ArrowLeft, BookOpenText, CheckCircle, Confetti, GearSix } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { MotionButton } from '../../components/motion';
import { Select } from '../../components/Select';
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
  const [deck, setDeck] = useState('all');
  // The session's queue is a snapshot taken when it starts (see review.ts).
  const [session, dispatch] = useReducer(runReducer, null);

  const mk = useCallback(() => buildQueue(lang.decks, deck, progress, state.settings.level, state.settings.newPerDay), [lang, deck, progress, state.settings.level, state.settings.newPerDay]);
  const preview = useMemo(() => mk(), [mk]);

  const start = () => {
    const q = mk();
    dispatch({ type: 'start', run: startRun(q.due, q.newCards) });
  };

  const id = session ? currentCard(session) : undefined;
  const content = id ? lang.cardView(id) : null;

  if (!session) {
    const nothing = !preview.due.length && !preview.newCards.length;
    return (
      <section>
        <PageHeader title="Flashcards" sub={<>Each card comes back right before you would forget it. Rate yourself honestly: <b>Again</b> if you forgot, <b>Good</b> if you remembered.</>} />
        <div className="card raised fc-start">
          {lang.decks.length > 1 && (
            <div className="field deck-field">
              <span className="field-label" id="deck-label">Deck</span>
              <Select value={deck} onChange={setDeck} aria-labelledby="deck-label" options={[
                { value: 'all', label: `All (${lang.decks.map((d) => d.label).join(' and ')})` },
                ...lang.decks.map((d) => ({ value: d.id, label: `${d.label} only` })),
              ]} />
            </div>
          )}
          {nothing ? (
            <EmptyState icon={<CheckCircle />} title="You are all caught up"
              actions={<>
                <MotionButton className="btn" onClick={() => nav('vocab')}><BookOpenText />Add words</MotionButton>
                <MotionButton className="btn ghost" onClick={() => nav('settings')}><GearSix />New cards per day</MotionButton>
              </>}>
              No reviews are due and today's new cards are used up. Come back tomorrow, add words from Vocabulary, or allow more new cards per day in Settings.
            </EmptyState>
          ) : (
            <>
              <div className="fc-counts">
                <div><p className="big">{preview.due.length}</p><span>reviews due</span></div>
                <div><p className="big">{preview.newCards.length}</p><span>new cards (up to {state.settings.newPerDay} a day)</span></div>
              </div>
              <MotionButton className="btn primary large" onClick={start}>Start session</MotionButton>
              <p className="shortcut-hint">Shortcuts: <kbd>Space</kbd> shows the answer, then <kbd>1</kbd> to <kbd>4</kbd> rate the card.</p>
            </>
          )}
        </div>
      </section>
    );
  }

  if (!content) {
    return (
      <section>
        <PageHeader title="Flashcards" />
        <div className="card raised fc-stage">
          <EmptyState icon={<Confetti />} title="Session complete"
            actions={<MotionButton className="btn" onClick={() => dispatch({ type: 'stop' })}><ArrowLeft />Back to flashcards</MotionButton>}>
            You rated {session.rated} {session.rated === 1 ? 'card' : 'cards'}. The next reviews will be ready tomorrow.
          </EmptyState>
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader title="Flashcards" />
      <CardReview run={session} dispatch={dispatch} />
    </section>
  );
}
