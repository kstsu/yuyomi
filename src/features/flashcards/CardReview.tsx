import { useCallback, useEffect, type ReactNode } from 'react';
import { useApp, useLang } from '../../lib/store';
import { newCard, previewIntervals, Rating, type Grade } from '../../lib/srs';
import { applyRating } from '../../lib/rating';
import { NativeCredit, PracticeButton, Reading, SpeakButton } from '../../components/common';
import { Split } from '../../components/Split';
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

const frontSize = (s: string) => { const n = [...s].length; return n <= 4 ? '' : n <= 7 ? 'len-m' : n <= 16 ? 'len-l' : 'len-xl'; };

/**
 * The card being reviewed in a run: the front on the left, the answer and the four grades on the right, and their keys
 * (Space, 1 to 4). `top` and `foot` go above and below the answer. Ratings are saved
 * through applyRating, exactly like everywhere else, then passed to `dispatch`. Renders nothing when the run is over.
 * `cardView` shows any card of the run, the learner's own cards included (useStudySource).
 */
export function CardReview({ run, dispatch, cardView, top, foot }: {
  run: ReviewRun; dispatch: (a: ReviewAction) => void; cardView: StudySource['cardView']; top?: ReactNode; foot?: ReactNode;
}) {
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

  const side = (
    <>
      <Reveal key={`${id}-${run.idx}`} className={`fc-front jp ${content.frontLarge ? 'xxl' : frontSize(content.front)}`} lang={lang.id}>{content.front}</Reveal>
      <div className="fc-sound">
        {shown && (
          <Reveal>
            <div className="fc-reading">
              {(!content.plain || content.reading) && <Reading w={content.word} r={content.reading} />}
              <SpeakButton text={content.speak} nativeKey={content.speakKey ?? content.word} />
            </div>
            {content.pitchId && <PitchAccent id={content.pitchId} reading={content.reading} />}
            <NativeCredit k={content.speakKey ?? content.word} />
          </Reveal>
        )}
      </div>
    </>
  );

  return (
    <Split side={side}>
      {top}
      <div className="fc-meta">
        <span>{remaining} {remaining === 1 ? 'card' : 'cards'} left</span>
        {run.newIds.includes(id) && !progress.cards[id] && <span className="chip">New card</span>}
      </div>
      <div aria-live="polite">
        {shown && (
          <Reveal className="fc-back">
            <p className={`meaning${content.plain ? ' fc-plain' : ''}`}>{content.meaning}</p>
            {content.notes && <p className="fc-notes">{content.notes}</p>}
            {content.example && (
              <div className="fc-example">
                <div className="row"><span className="jp" lang={lang.id}>{content.example.text}</span><SpeakButton text={content.example.reading && lang.id === 'ja' ? content.example.reading : content.example.text} nativeKey={content.example.text} credit /></div>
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
        <MotionButton className="btn primary large fc-show" onClick={reveal}>Show answer<kbd>Space</kbd></MotionButton>
      ) : (
        <Reveal className="grades" role="group" aria-label="How well did you remember it?">
          {GRADES.map((g) => (
            <MotionButton key={g.g} className={`btn grade ${g.cls}`} onClick={() => rate(g.g)} aria-keyshortcuts={g.key}>
              <span className="g-label">{g.label}</span><small>Next in {iv[g.g]}</small><kbd>{g.key}</kbd>
            </MotionButton>
          ))}
        </Reveal>
      )}
      {foot}
    </Split>
  );
}
