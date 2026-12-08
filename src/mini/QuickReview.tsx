import { useCallback, useEffect, useRef, useState } from 'react';
import { MainNotReady, waitForMain, type Grade, type HelloData, type MiniCard, type Requester } from '../lib/miniProtocol';
import { playSound, setSoundConfig } from '../lib/sounds';
import { MotionButton, Reveal } from '../components/motion';
import { SealCheck, SpeakerHigh, WarningCircle } from '../components/icons';
import { configureSpeech, say } from './speech';
import { miniClose, openMain } from './native';

const GRADES: { g: Grade; label: string; cls: string }[] = [
  { g: 1, label: 'Again', cls: 'again' },
  { g: 2, label: 'Hard', cls: 'hard' },
  { g: 3, label: 'Good', cls: 'good' },
  { g: 4, label: 'Easy', cls: 'easy' },
];
/** The "done" and "all caught up" screens close themselves after this long. */
const DONE_CLOSE_MS = 3500;

type View =
  | { kind: 'connecting' }
  | { kind: 'failed'; message: string }
  | { kind: 'review'; hello: HelloData; index: number; shown: boolean; card: MiniCard }
  | { kind: 'done'; hello: HelloData; reviewed: number };

const frontSize = (s: string) => { const n = [...s].length; return n <= 3 ? '' : n <= 6 ? 'len-m' : 'len-l'; };

export function QuickReview({ connect }: { connect: () => Promise<Requester> }) {
  const [view, setView] = useState<View>({ kind: 'connecting' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requester = useRef<Requester | null>(null);

  useEffect(() => {
    let cancelled = false;
    connect()
      .then((r) => { requester.current = r; return waitForMain(r); })
      .then((hello) => {
        if (cancelled) return;
        setSoundConfig(hello.settings.sounds, hello.settings.soundVolume);
        configureSpeech(hello.settings, hello.lang, hello.ttsLocale);
        const first = hello.due[0];
        setView(first ? { kind: 'review', hello, index: 0, shown: false, card: first } : { kind: 'done', hello, reviewed: 0 });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setView({ kind: 'failed', message: e instanceof MainNotReady ? 'Kotoba is still starting or did not answer.' : String((e as Error)?.message ?? e) });
      });
    return () => { cancelled = true; };
  }, [connect, attempt]);

  const reveal = useCallback(() => {
    setView((v) => (v.kind === 'review' && !v.shown ? { ...v, shown: true } : v));
    if (view.kind === 'review' && !view.shown) playSound('flip');
  }, [view]);

  const rate = useCallback(async (g: Grade) => {
    if (view.kind !== 'review' || !view.shown || busy || !requester.current) return;
    setBusy(true);
    setError(null);
    try {
      await requester.current.request({ kind: 'rate', lang: view.hello.lang, cardId: view.card.id, grade: g });
      playSound(g === 1 ? 'wrong' : 'correct');
      const next = view.hello.due[view.index + 1];
      setView(next ? { ...view, index: view.index + 1, shown: false, card: next } : { kind: 'done', hello: view.hello, reviewed: view.index + 1 });
    } catch (e) {
      setError(e instanceof MainNotReady ? 'Kotoba did not answer, so this rating was not saved. Try again.' : String((e as Error)?.message ?? e));
    } finally {
      setBusy(false);
    }
  }, [view, busy]);

  // Space shows the answer, 1 to 4 rate it (Esc is handled by the window).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      // e.key as well as e.code: keys sent by other software (macro tools, remote desktop) can arrive without a code.
      if (e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        if (view.kind !== 'review' || view.shown) return;
        e.preventDefault();
        reveal();
        return;
      }
      const g = Number(e.key);
      if (g >= 1 && g <= 4) { e.preventDefault(); void rate(g as Grade); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, reveal, rate]);

  const done = view.kind === 'done';
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(miniClose, DONE_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [done]);

  if (view.kind === 'connecting') {
    return <div className="mini-body mini-center" role="status"><p className="muted">Getting your cards…</p></div>;
  }

  if (view.kind === 'failed') {
    return (
      <div className="mini-body mini-center">
        <p className="mini-problem" role="alert"><WarningCircle />{view.message}</p>
        <div className="row center">
          <MotionButton className="btn small" onClick={() => { setView({ kind: 'connecting' }); setAttempt((n) => n + 1); }}>Try again</MotionButton>
          <MotionButton className="btn small ghost" onClick={() => openMain('flashcards')}>Open Kotoba</MotionButton>
        </div>
      </div>
    );
  }

  if (view.kind === 'done') {
    const more = view.hello.dueTotal - view.reviewed;
    return (
      <div className="mini-body mini-center" role="status">
        <Reveal className="mini-done">
          <SealCheck className="mini-done-icon" />
          <p className="mini-done-title">{view.reviewed === 0 ? 'All caught up' : `${view.reviewed} ${view.reviewed === 1 ? 'card' : 'cards'} reviewed`}</p>
          <p className="muted small">{view.reviewed === 0 ? 'Nothing is due right now.' : more > 0 ? `${more} more due in Kotoba.` : 'That was everything due.'}</p>
        </Reveal>
        {more > 0 && view.reviewed > 0 && <MotionButton className="btn small" onClick={() => openMain('flashcards')}>Keep going in Kotoba</MotionButton>}
      </div>
    );
  }

  const { card, shown, hello, index } = view;
  const left = hello.due.length - index;
  return (
    <>
      <div className="mini-body" aria-live="polite">
        <p className="mini-count muted small">{left} of {hello.due.length} left</p>
        <Reveal key={card.id} className={`mini-front jp ${card.frontLarge ? 'xl' : frontSize(card.front)}`} lang={hello.lang}>{card.front}</Reveal>
        {shown && (
          <Reveal className="mini-back">
            <div className="row center">
              {card.reading && card.reading !== card.word && <span className="jp" lang={hello.lang}>{card.reading}</span>}
              <MotionButton className="icon-btn" aria-label={`Play audio: ${card.speak}`} title="Play audio"
                onClick={() => { void say(hello.lang, card.speak, card.speakKey ?? card.word).then((err) => setError(err)); }}>
                <SpeakerHigh />
              </MotionButton>
            </div>
            <p className="mini-meaning">{card.meaning}</p>
          </Reveal>
        )}
        {error && <p className="mini-problem small" role="alert"><WarningCircle />{error}</p>}
      </div>
      <div className="mini-foot">
        {!shown ? (
          <MotionButton className="btn primary wide" onClick={reveal}>Show answer <kbd>Space</kbd></MotionButton>
        ) : (
          <div className="grades mini-grades" role="group" aria-label="How well did you remember it?">
            {GRADES.map((g) => (
              <MotionButton key={g.g} className={`btn grade ${g.cls}`} disabled={busy} onClick={() => void rate(g.g)} aria-keyshortcuts={String(g.g)}>
                <span className="g-label">{g.label}</span><small>{card.intervals[g.g]}</small><kbd>{g.g}</kbd>
              </MotionButton>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
