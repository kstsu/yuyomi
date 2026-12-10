import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { buildQueue } from './queue';
import { newCard, previewIntervals, Rating, type Grade } from '../../lib/srs';
import { applyRating } from '../../lib/rating';
import { ArrowClockwise, ArrowLeft, BookOpenText, CheckCircle, Confetti, GearSix, WarningCircle } from '../../components/icons';
import { EmptyState, JpText, LineSkeleton, PageHeader, PracticeButton, SpeakButton } from '../../components/common';
import { MotionButton, Reveal } from '../../components/motion';
import { Select } from '../../components/Select';
import { playSound } from '../../lib/sounds';
import { useStudySource } from '../../lib/useDecks';

const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: Rating.Again, label: 'Again', key: '1', cls: 'again' },
  { g: Rating.Hard, label: 'Hard', key: '2', cls: 'hard' },
  { g: Rating.Good, label: 'Good', key: '3', cls: 'good' },
  { g: Rating.Easy, label: 'Easy', key: '4', cls: 'easy' },
];

/** Long words get a smaller display size so they stay on one line; long fronts of own cards wrap as text. */
const frontSize = (s: string) => { const n = [...s].length; return n <= 4 ? '' : n <= 7 ? 'len-m' : n <= 16 ? 'len-l' : 'len-xl'; };

export function Flashcards() {
  const { state, nav } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const study = useStudySource();
  const [picked, setPicked] = useState('all');
  // A deck that was deleted or turned off since it was picked falls back to all decks.
  const deck = study.decks.some((d) => d.id === picked) ? picked : 'all';
  // Snapshot the session queue when it starts so ratings don't reshuffle it.
  const [session, setSession] = useState<string[] | null>(null);
  const [newSet, setNewSet] = useState<Set<string>>(new Set());
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const mk = useCallback(() => buildQueue(study.decks, deck, progress, state.settings.level, state.settings.newPerDay), [study.decks, deck, progress, state.settings.level, state.settings.newPerDay]);
  const preview = useMemo(() => mk(), [mk]);

  const start = () => {
    const q = mk();
    setNewSet(new Set(q.newCards));
    setSession([...q.due, ...q.newCards]);
    setIdx(0); setShown(false); setDoneCount(0);
  };

  const id = session?.[idx];
  const content = id ? study.cardView(id) : null;
  const stored = id ? progress.cards[id] ?? newCard() : null;

  /** Shows the back of the card with a paper swish. */
  const reveal = useCallback(() => { if (!shown) playSound('flip'); setShown(true); }, [shown]);

  const rate = useCallback((g: Grade) => {
    if (!id || !stored) return;
    // Reschedule, count the review, record learned words and mistakes (shared with quick review).
    updateProgress((p) => applyRating(p, id, g, content));
    setDoneCount((c) => c + 1);
    playSound(g === Rating.Again ? 'wrong' : 'correct');
    // Cards rated Again come back at the end of this session.
    setSession((q) => (q && g === Rating.Again ? [...q, id] : q));
    setIdx((i) => i + 1);
    setShown(false);
  }, [id, stored, content, updateProgress]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!session || !content || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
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
  }, [session, content, shown, rate, reveal]);

  if (!session) {
    const nothing = !preview.due.length && !preview.newCards.length;
    return (
      <section>
        <PageHeader title="Flashcards" sub={<>Each card comes back right before you would forget it. Rate yourself honestly: <b>Again</b> if you forgot, <b>Good</b> if you remembered.</>} />
        <div className="card raised fc-start">
          {study.error && (
            <div className="banner error" role="alert">
              <WarningCircle />
              <span className="banner-body">Your own decks could not be loaded, so only the built-in cards are here. {study.error}</span>
              <MotionButton className="btn small" onClick={study.retry}><ArrowClockwise />Try again</MotionButton>
            </div>
          )}
          {study.decks.length > 1 && (
            <div className="field deck-field">
              <span className="field-label" id="deck-label">Deck</span>
              <Select value={deck} onChange={setPicked} aria-labelledby="deck-label" options={[
                { value: 'all', label: study.decks.length > lang.decks.length ? 'All decks' : `All (${study.decks.map((d) => d.label).join(' and ')})` },
                ...study.decks.map((d) => ({ value: d.id, label: `${d.label} only` })),
              ]} />
            </div>
          )}
          {study.loading ? (
            <LineSkeleton lines={3} label="Loading your decks" />
          ) : nothing ? (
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

  if (!content || !stored) {
    return (
      <section>
        <PageHeader title="Flashcards" />
        <div className="card raised fc-stage">
          <EmptyState icon={<Confetti />} title="Session complete"
            actions={<MotionButton className="btn" onClick={() => setSession(null)}><ArrowLeft />Back to flashcards</MotionButton>}>
            You rated {doneCount} {doneCount === 1 ? 'card' : 'cards'}. The next reviews will be ready tomorrow.
          </EmptyState>
        </div>
      </section>
    );
  }

  const iv = previewIntervals(stored);
  const remaining = session.length - idx;

  return (
    <section>
      <PageHeader title="Flashcards" />
      <div className="fc-stage">
      <div className="fc-meta">
        <span>{remaining} {remaining === 1 ? 'card' : 'cards'} left</span>
        {newSet.has(id!) && !progress.cards[id!] && <span className="chip ok">New card</span>}
      </div>
      <div className="card raised flashcard" aria-live="polite">
        <Reveal key={`${id}-${idx}`} className={`fc-front jp ${content.frontLarge ? 'xxl' : frontSize(content.front)}`} lang={lang.id}>{content.front}</Reveal>
        {shown && (
          <Reveal className="fc-back">
            <div className="row center">
              {content.plain && !content.reading ? <span className="jp lg fc-plain" lang={lang.id}>{content.word}</span> : <JpText w={content.word} r={content.reading} size="lg" />}
              <SpeakButton text={content.speak} nativeKey={content.speakKey ?? content.word} credit />
            </div>
            <p className="meaning fc-plain">{content.meaning}</p>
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
    </section>
  );
}
