import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { buildQueue } from './queue';
import { newCard, previewIntervals, review, Rating, type Grade } from '../../lib/srs';
import { JpText, PracticeButton, SpeakButton } from '../../components/common';

const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: Rating.Again, label: 'Again', key: '1', cls: 'again' },
  { g: Rating.Hard, label: 'Hard', key: '2', cls: 'hard' },
  { g: Rating.Good, label: 'Good', key: '3', cls: 'good' },
  { g: Rating.Easy, label: 'Easy', key: '4', cls: 'easy' },
];

export function Flashcards() {
  const { state } = useApp();
  const { lang, progress, updateProgress, logActivity } = useLang();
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

  const rate = useCallback((g: Grade) => {
    if (!id || !stored) return;
    const isNew = !progress.cards[id];
    const next = review(stored, g);
    updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: next } }));
    logActivity({ reviews: 1, newCards: isNew ? 1 : 0 });
    setDoneCount((c) => c + 1);
    // Cards rated Again come back at the end of this session.
    setSession((q) => (q && g === Rating.Again ? [...q, id] : q));
    setIdx((i) => i + 1);
    setShown(false);
  }, [id, stored, progress.cards, updateProgress, logActivity]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!session || !content || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if (e.code === 'Space') {
        // A focused button/link handles Space itself; don't hijack it.
        if (t?.closest('button, a[href], summary, [role="button"]')) return;
        e.preventDefault(); setShown(true); return;
      }
      if (shown) { const g = GRADES.find((x) => x.key === e.key); if (g) rate(g.g); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, content, shown, rate]);

  if (!session) {
    return (
      <section>
        <h1>Flashcards</h1>
        <div className="card">
          <p>Spaced repetition shows each card right before you would forget it. Rate honestly: <b>Again</b> if you forgot, <b>Good</b> if you remembered.</p>
          <div className="row">
            <label>Deck{' '}
              <select value={deck} onChange={(e) => setDeck(e.target.value)}>
                {lang.decks.length > 1 && <option value="all">All ({lang.decks.map((d) => d.label).join(' + ')})</option>}
                {lang.decks.map((d) => <option key={d.id} value={d.id}>{d.label} only</option>)}
              </select>
            </label>
          </div>
          <p><b>{preview.due.length}</b> reviews due · <b>{preview.newCards.length}</b> new cards (limit {state.settings.newPerDay}/day)</p>
          <button className="btn primary" onClick={start} disabled={!preview.due.length && !preview.newCards.length}>Start session</button>
          <p className="muted small">Keyboard: Space = show answer, 1 Again · 2 Hard · 3 Good · 4 Easy</p>
        </div>
      </section>
    );
  }

  if (!content || !stored) {
    return (
      <section>
        <h1>Flashcards</h1>
        <div className="card center">
          <p className="big">Well done!</p>
          <p>Session complete — {doneCount} reviews. Come back tomorrow for more.</p>
          <button className="btn" onClick={() => setSession(null)}>Back</button>
        </div>
      </section>
    );
  }

  const iv = previewIntervals(stored);
  const remaining = session.length - idx;

  return (
    <section>
      <div className="row between"><h1>Flashcards</h1><span className="muted">{remaining} left {newSet.has(id!) && !progress.cards[id!] && <span className="chip now">new</span>}</span></div>
      <div className="card flashcard" aria-live="polite">
        <div className={`fc-front jp ${content.frontLarge ? 'xxl' : 'xl'}`} lang={lang.id}>{content.front}</div>
        {shown && (
          <div className="fc-back">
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
          </div>
        )}
      </div>
      {!shown ? (
        <button className="btn primary wide" onClick={() => setShown(true)}>Show answer <kbd>Space</kbd></button>
      ) : (
        <div className="grades">
          {GRADES.map((g) => (
            <button key={g.g} className={`btn grade ${g.cls}`} onClick={() => rate(g.g)}>
              <span>{g.label}</span><small>{iv[g.g]}</small><kbd>{g.key}</kbd>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
