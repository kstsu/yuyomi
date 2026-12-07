import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { buildQueue } from './queue';
import { newCard, previewIntervals, review, Rating, type Grade } from '../../lib/srs';
import { ArrowLeft, BookOpenText, CheckCircle, Confetti, GearSix } from '../../components/icons';
import { EmptyState, JpText, PageHeader, PracticeButton, SpeakButton } from '../../components/common';
import { MotionButton, Reveal } from '../../components/motion';
import { Select } from '../../components/Select';
import { playSound } from '../../lib/sounds';

const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: Rating.Again, label: 'Again', key: '1', cls: 'again' },
  { g: Rating.Hard, label: 'Hard', key: '2', cls: 'hard' },
  { g: Rating.Good, label: 'Good', key: '3', cls: 'good' },
  { g: Rating.Easy, label: 'Easy', key: '4', cls: 'easy' },
];

/** Long words get a smaller display size so they stay on one line. */
const frontSize = (s: string) => { const n = [...s].length; return n <= 4 ? '' : n <= 7 ? 'len-m' : 'len-l'; };

export function Flashcards() {
  const { state, nav } = useApp();
  const { lang, progress, updateProgress, logActivity, logMistake } = useLang();
  const [deck, setDeck] = useState('all');
  // Snapshot the session queue when it starts so ratings don't reshuffle it.
  const [session, setSession] = useState<string[] | null>(null);
  const [newSet, setNewSet] = useState<Set<string>>(new Set());
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const mk = useCallback(() => buildQueue(lang.decks, deck, progress, state.settings.level, state.settings.newPerDay), [lang, deck, progress, state.settings.level, state.settings.newPerDay]);
  const preview = useMemo(() => mk(), [mk]);

  const start = () => {
    const q = mk();
    setNewSet(new Set(q.newCards));
    setSession([...q.due, ...q.newCards]);
    setIdx(0); setShown(false); setDoneCount(0);
  };

  const id = session?.[idx];
  const content = id ? lang.cardView(id) : null;
  const stored = id ? progress.cards[id] ?? newCard() : null;

  /** Shows the back of the card with a paper swish. */
  const reveal = useCallback(() => { if (!shown) playSound('flip'); setShown(true); }, [shown]);

  const rate = useCallback((g: Grade) => {
    if (!id || !stored) return;
    const isNew = !progress.cards[id];
    const next = review(stored, g);
    updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: next } }));
    // A new card answered from memory for the first time counts as learned today (study record, Today).
    logActivity({ reviews: 1, newCards: isNew ? 1 : 0 }, isNew && g !== Rating.Again && content ? [content.word] : undefined);
    setDoneCount((c) => c + 1);
    // Cards rated Again come back at the end of this session.
    playSound(g === Rating.Again ? 'wrong' : 'correct');
    if (g === Rating.Again && content) logMistake({ source: 'flashcards', item: content.word, reading: content.reading, answer: content.meaning, note: 'Rated Again' });
    setSession((q) => (q && g === Rating.Again ? [...q, id] : q));
    setIdx((i) => i + 1);
    setShown(false);
  }, [id, stored, content, progress.cards, updateProgress, logActivity, logMistake]);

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
            <div className="row center"><JpText w={content.word} r={content.reading} size="lg" /><SpeakButton text={content.speak} nativeKey={content.speakKey ?? content.word} credit /></div>
            <p className="meaning">{content.meaning}</p>
            {content.example && (
              <div className="example">
                <div className="row center"><span className="jp" lang={lang.id}>{content.example.text}</span><SpeakButton text={content.example.reading && lang.id === 'ja' ? content.example.reading : content.example.text} nativeKey={content.example.text} credit /></div>
                {state.settings.showFurigana && content.example.reading && content.example.reading !== content.example.text && <div className="muted jp small">{content.example.reading}</div>}
                {state.settings.showRomaji && <div className="muted small">{lang.romanize(content.example.reading ?? content.example.text)}</div>}
                <div className="muted">{content.example.en}</div>
              </div>
            )}
            {content.extra}
            <PracticeButton text={content.word} reading={content.reading} meaning={content.meaning} />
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
