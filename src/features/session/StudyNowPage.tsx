import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dayKey } from '../../lib/dates';
import { canSpeak } from '../../lib/audioProbe';
import { playSound } from '../../lib/sounds';
import { buildQueue } from '../flashcards/queue';
import { CardReview } from '../flashcards/CardReview';
import type { ReviewAction } from '../flashcards/review';
import { listeningMistake } from '../listening/quiz';
import { ChoiceOptions, ListenFeedback, PlayButtons, playItem } from '../listening/ListenParts';
import { usePronunciationCheck, type EngineState } from '../pronunciation/usePronunciationCheck';
import { PronError, PronResult, RecordPanel, playTarget } from '../pronunciation/PronParts';
import { ShadowTarget } from '../shadowing/ShadowTarget';
import { useAudioProbe } from '../../components/VoiceCheck';
import { LineSkeleton, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';
import { ArrowRight, SkipForward } from '../../components/icons';
import { SESSION_CARD_CAP, STEPS, STEP_LABEL, planCards, visibleSteps, wantsCardsOnlyRound, sessionReducer, type SessionAction, type SessionState, type SkipReason } from './session';
import { rememberSession, recalledSession, sessionKey } from './sessionMemory';
import { SessionSteps } from './SessionSteps';
import { SessionSummary } from './SessionSummary';
import './session.css';
import { newSession } from './start';
import { useStudySource } from '../../lib/useDecks';
import { useStopAudioOnLeave } from '../../lib/useStopAudioOnLeave';
import type { StudySource } from '../../lib/customDecks';
import { ArrowClockwise, WarningCircle } from '../../components/icons';

/**
 * Study now: today's session, opened from the big button on Today (or "Study now" in the tray menu). An unfinished
 * session of the same day is continued; its cards are taken again from the live queue, so nothing is done twice.
 * The learner's own decks that are on are part of the cards, like Flashcards' "All decks", so their file is loaded
 * before the session is planned.
 */
export function StudyNowPage() {
  const study = useStudySource();
  if (study.loading) {
    return (
      <section className="session">
        <PageHeader title="Study now" />
        <div className="card"><LineSkeleton lines={3} label="Loading your decks" /></div>
      </section>
    );
  }
  return <StudyNowSession study={study} />;
}

function StudyNowSession({ study }: { study: ReturnType<typeof useStudySource> }) {
  const { state, nav } = useApp();
  const { lang, progress } = useLang();
  const [keyAtOpen] = useState(() => sessionKey(lang.id, dayKey()));
  const [session, dispatch] = useReducer(sessionReducer, null, (): SessionState => {
    const saved = recalledSession(keyAtOpen);
    // "Study a little more" is a round of cards only, as the button promises, unless listening or speaking still waits on setup.
    if (!saved || saved.step === 'summary') return newSession(lang, progress, state.settings, Math.random, study, !!saved && wantsCardsOnlyRound(saved));
    if (saved.step !== 'cards') return saved;
    const q = buildQueue(study.decks, 'all', progress, state.settings.level, state.settings.newPerDay);
    // The cards already done count towards the session's size, so coming back does not start a second full round.
    return sessionReducer(saved, { type: 'refreshCards', plan: planCards(q.due, q.newCards, Math.max(0, SESSION_CARD_CAP - saved.run.rated)) });
  });
  useEffect(() => { rememberSession(keyAtOpen, session); }, [keyAtOpen, session]);
  useStopAudioOnLeave();
  const { probe } = useAudioProbe();
  const [firstStep] = useState(session.step);

  return (
    <section className="session">
      <PageHeader title="Study now"
        sub={session.step === 'summary' ? undefined : session.cardsOnly ? 'A few more cards. Everything you do is saved as you go.' : 'One short session: your cards, one listening question and one sentence to say. Everything you do is saved as you go.'}
        actions={session.step === 'summary' ? undefined : <MotionButton className="btn ghost" onClick={() => nav('dashboard')}>Finish later</MotionButton>} />
      {study.error && (
        <div className="banner error" role="alert">
          <WarningCircle />
          <span className="banner-body">Your own decks could not be loaded, so this session uses only the built-in cards. {study.error}</span>
          <MotionButton className="btn small" onClick={study.retry}><ArrowClockwise />Try again</MotionButton>
        </div>
      )}
      <SessionSteps session={session} />
      <p className="sr-only" role="status">{session.step === 'summary' ? 'Today\'s session is done' : `${STEP_LABEL[session.step]}, step ${STEPS.indexOf(session.step) + 1} of ${visibleSteps(session).length}`}</p>
      <AnimatePresence mode="wait" initial={false}>
        <Reveal key={session.step} className="session-step">
          {session.step !== 'summary' && <StepHeading focusOnShow={session.step !== firstStep}>{STEP_LABEL[session.step]}</StepHeading>}
          {session.step === 'cards' ? <CardsStep session={session} dispatch={dispatch} cardView={study.cardView} />
            : session.step === 'listen' ? <ListenStep session={session} dispatch={dispatch} audioOk={probe ? canSpeak(probe) : null} />
              : session.step === 'speak' ? <SpeakStep session={session} dispatch={dispatch} />
                : <SessionSummary session={session} />}
        </Reveal>
      </AnimatePresence>
    </section>
  );
}

/** Names the step for screen readers. When the step changes, focus moves here, so it is not lost with the old step. */
function StepHeading({ focusOnShow, children }: { focusOnShow: boolean; children: string }) {
  const el = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focusOnShow) el.current?.focus(); }, [focusOnShow]);
  return <h2 ref={el} tabIndex={-1} className="sr-only">{children}</h2>;
}

type StepProps = { session: SessionState; dispatch: (a: SessionAction) => void };

function SkipButton({ label, onSkip }: { label: string; onSkip: () => void }) {
  return <MotionButton className="btn ghost small session-skip" onClick={onSkip}><SkipForward />{label}</MotionButton>;
}

function CardsStep({ session, dispatch, cardView }: StepProps & { cardView: StudySource['cardView'] }) {
  const cardDispatch = useCallback((action: ReviewAction) => dispatch({ type: 'card', action }), [dispatch]);
  return (
    <>
      <CardReview run={session.run} dispatch={cardDispatch} cardView={cardView} />
      <div className="session-foot">
        <p className="shortcut-hint"><kbd>Space</kbd> shows the answer, then <kbd>1</kbd> to <kbd>4</kbd> rate the card.</p>
        <SkipButton label="Stop the cards here" onSkip={() => dispatch({ type: 'skip', reason: 'byUser', step: 'cards' })} />
      </div>
    </>
  );
}

/** One "pick the meaning" question; skipped with a note when nothing can speak. */
function ListenStep({ session, dispatch, audioOk }: StepProps & { audioOk: boolean | null }) {
  const { logActivity, logMistake } = useLang();
  const q = session.listen;
  const answered = session.listenAnswer;
  useEffect(() => { if (audioOk === false) dispatch({ type: 'skip', reason: 'noAudio', step: 'listen' }); }, [audioOk, dispatch]);
  // The learner just acted (rated a card or pressed Study now), so playing the question right away is expected.
  const played = useRef(false);
  useEffect(() => {
    if (audioOk && q && !answered && !played.current) { played.current = true; playItem(q.item); }
  }, [audioOk, q, answered]);

  if (!q) return null;
  if (audioOk === null) return <div className="card"><LineSkeleton label="Checking the audio" /></div>;
  if (!audioOk) return null;

  const pickAnswer = (given: string) => {
    const ok = given === q.item.answer;
    playSound(ok ? 'correct' : 'wrong');
    // Counted and noted exactly like the Listening page.
    if (!ok) logMistake(listeningMistake(q.item, 'meaning', given));
    logActivity({ reviews: 1 });
    dispatch({ type: 'answered', ok });
  };

  return (
    <div className="card quiz">
      <p className="quiz-meta">Listen, then pick what it means.</p>
      <PlayButtons item={q.item} />
      <ChoiceOptions options={q.options} answer={q.item.answer} answered={!!answered} onPick={pickAnswer} />
      <AnimatePresence>
        {answered ? (
          <ListenFeedback key="result" item={q.item} ok={answered.ok}>
            <MotionButton className="btn primary" onClick={() => dispatch({ type: 'next' })} autoFocus>Continue<ArrowRight /></MotionButton>
          </ListenFeedback>
        ) : null}
      </AnimatePresence>
      {!answered && <SkipButton label="Skip listening" onSkip={() => dispatch({ type: 'skip', reason: 'byUser', step: 'listen' })} />}
    </div>
  );
}

const ENGINE_SKIP: Partial<Record<EngineState, SkipReason>> = {
  web: 'speechWeb', unsupported: 'speechUnsupported', missing: 'speechMissing', failed: 'speechFailed',
};

/** One shadowing attempt; skipped with a note when the speech check is not available, never blocking. */
function SpeakStep({ session, dispatch }: StepProps) {
  const target = session.speak;
  const onScored = useCallback((r: { score: number }) => dispatch({ type: 'spoken', score: r.score }), [dispatch]);
  const check = usePronunciationCheck({ onScored });
  const skipFor = ENGINE_SKIP[check.engine];
  useEffect(() => { if (skipFor) dispatch({ type: 'skip', reason: skipFor, step: 'speak' }); }, [skipFor, dispatch]);
  const played = useRef(false);
  useEffect(() => {
    if (check.engine === 'ready' && target && !played.current) { played.current = true; if (!check.recording) playTarget(target); }
  }, [check.engine, check.recording, target]);
  const tried = session.speakScore !== null;

  if (!target || skipFor) return null;
  if (check.engine === 'checking') return <div className="card"><LineSkeleton label="Checking the speech engine" /></div>;

  return (
    <>
      <ShadowTarget target={target} recording={check.recording} />
      <RecordPanel check={check} target={target}
        idleHint={tried ? 'Want another go? Record again, or carry on.' : 'Listen, then press Record and say it. Press Stop when you finish.'}
        recordingHint="Recording. Say the sentence, then press Stop." />
      <PronError error={check.error} />
      {check.result && <PronResult result={check.result} myAudio={check.myAudio} />}
      <div className="session-foot">
        {tried
          ? <MotionButton className="btn primary" onClick={() => dispatch({ type: 'next' })} disabled={check.recording || check.busy}>See how it went<ArrowRight /></MotionButton>
          : <SkipButton label="Skip speaking" onSkip={() => dispatch({ type: 'skip', reason: 'byUser', step: 'speak' })} />}
      </div>
    </>
  );
}
