import { useCallback, useEffect } from 'react';
import { useApp, useLang } from '../../lib/store';
import { newCard, previewIntervals, Rating, type Grade } from '../../lib/srs';
import { applyRating } from '../../lib/rating';
import { JpText, PracticeButton, SpeakButton } from '../../components/common';
import { MotionButton, Reveal } from '../../components/motion';
import { playSound } from '../../lib/sounds';
import { PitchAccent } from '../pitch/PitchAccent';
import { cardsLeft, currentCard, type ReviewAction, type ReviewRun } from './review';
import type { StudySource } from '../../lib/customDecks';

const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: Rating.Again, label: 'Again', key: '1', cls: 'again' },
  { g: Rating.Hard, label: 'Hard', key: '2', cls: 'hard' },
  { g: Rating.Good, label: 'Good', key: '3', cls: 'good' },
  { g: Rating.Easy, label: 'Easy', key: '4', cls: 'easy' },
];

/** Long words get a smaller display size so they stay on one line; long fronts of own cards wrap as text. */
/** The thresholds differ from the mini window's (src/mini/QuickReview.tsx) on purpose: that window is much smaller. */
const frontSize = (s: string) => { const n = [...s].length; return n <= 4 ? '' : n <= 7 ? 'len-m' : n <= 16 ? 'len-l' : 'len-xl'; };

/**
 * The card being reviewed in a run: front, answer, the four grades and their keys (Space, 1 to 4). Ratings are saved
 * through applyRating, exactly like everywhere else, then passed to `dispatch`. Renders nothing when the run is over.
 * `cardView` shows any card of the run, the learner's own cards included (useStudySource).
 */
export function CardReview({ run, dispatch, cardView }: { run: ReviewRun; dispatch: (a: ReviewAction) => void; cardView: StudySource['cardView'] }) {
  const { state } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const id = currentCard(run);
  const content = id ? cardView(id) : null;
  const stored = id ? progress.cards[id] ?? newCard() : null;
  const { shown } = run;

  /** Shows the back of the card with a paper swish. */
  const reveal = useCallback(() => { if (!shown) playSound('flip'); dispatch({ type: 'reveal' }); }, [shown, dispatch]);

  const rate = useCallback((g: Grade) => {
    if (!id) return;
    // Reschedule, count the review, record learned words and mistakes (shared with quick review).
    updateProgress((p) => applyRating(p, id, g, content));
    playSound(g === Rating.Again ? 'wrong' : 'correct');
    dispatch({ type: 'rated', id, grade: g });
  }, [id, content, updateProgress, dispatch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!content || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [role="combobox"], [contenteditable]:not([contenteditable="false"])')) return;
      if (e.code === 'Space') {
        // A focused button/link handles Space itself; don't hijack it.
        if (t?.closest('button, a[href], summary, [role="button"]')) return;
        e.preventDefault(); reveal(); return;
      }
      if (shown) { const g = GRADES.find((x) => x.key === e.key); if (g) rate(g.g); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [content, shown, rate, reveal]);

  if (!id || !content || !stored) return null;
  const iv = previewIntervals(stored);
  const remaining = cardsLeft(run);

  return (
    <div className="fc-stage">
      <div className="fc-meta">
        <span>{remaining} {remaining === 1 ? 'card' : 'cards'} left</span>
        {run.newIds.includes(id) && !progress.cards[id] && <span className="chip ok">New card</span>}
      </div>
      <div className="card raised flashcard" aria-live="polite">
        <Reveal key={`${id}-${run.idx}`} className={`fc-front jp ${content.frontLarge ? 'xxl' : frontSize(content.front)}`} lang={lang.id}>{content.front}</Reveal>
        {shown && (
          <Reveal className="fc-back">
            <div className="row center">
              {content.plain && !content.reading ? <span className="jp lg fc-plain" lang={lang.id}>{content.word}</span> : <JpText w={content.word} r={content.reading} size="lg" />}
              <SpeakButton text={content.speak} nativeKey={content.speakKey ?? content.word} credit />
            </div>
            {content.pitchId && <PitchAccent id={content.pitchId} reading={content.reading} />}
            <p className={content.plain ? 'meaning fc-plain' : 'meaning'}>{content.meaning}</p>
            {content.notes && <p className="fc-notes">{content.notes}</p>}
            {content.example && (
              <div className="example">
                <div className="row center"><span className="jp" lang={lang.id}>{content.example.text}</span><SpeakButton text={content.example.reading && lang.id === 'ja' ? content.example.reading : content.example.text} nativeKey={content.example.text} credit /></div>
                {state.settings.showFurigana && content.example.reading && content.example.reading !== content.example.text && <div className="muted jp small">{content.example.reading}</div>}
                {state.settings.showRomaji && <div className="muted small">{lang.romanize(content.example.reading ?? content.example.text)}</div>}
                <div className="muted">{content.example.en}</div>
              </div>
            )}
            {content.extra}
            {(!content.plain || content.reading) && <PracticeButton text={content.word} reading={content.reading} meaning={content.meaning} />}
          </Reveal>
        )}
      </div>
      {!shown ? (
        <MotionButton className="btn primary large wide" onClick={reveal}>Show answer <kbd>Space</kbd></MotionButton>
      ) : (
        <div className="grades" role="group" aria-label="How well did you remember it?">
          {GRADES.map((g) => (
            <MotionButton key={g.g} className={`btn grade ${g.cls}`} onClick={() => rate(g.g)} aria-keyshortcuts={g.key}>
              <span className="g-label">{g.label}</span><small>Next in {iv[g.g]}</small><kbd>{g.key}</kbd>
            </MotionButton>
          ))}
        </div>
      )}
    </div>
  );
}
