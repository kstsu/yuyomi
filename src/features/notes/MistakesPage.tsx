import { useCallback, useEffect, useState } from 'react';
import { useLang } from '../../lib/store';
import { SOURCE_LABEL, groupByDay, removeMistakes } from '../../lib/notebook';
import { parseDayKey } from '../../lib/dates';
import { playSound } from '../../lib/sounds';
import type { Mistake } from '../../lib/types';
import { ArrowLeft, Check, CheckCircle, Eraser, Play, SealCheck } from '../../components/icons';
import { EmptyState, PageHeader, SpeakButton } from '../../components/common';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';

const TITLE: Record<string, string> = { ja: '間違いノート', ko: '오답 노트' };
/** A practice round takes the most recent misses. */
const ROUND = 20;

const longDate = (d: string) => parseDayKey(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
/** Text the speech engine can say for an item (not grammar blanks). */
const speakable = (m: Mistake) => (m.source === 'grammar' ? null : m.source === 'conjugation' ? m.answer : m.reading ?? m.item);
/** Answers written in the language being learned (not an English meaning), so screen readers and fonts use it. */
const answerInLang = (m: Mistake) => m.source === 'grammar' || m.source === 'pronunciation' || m.source === 'conjugation';

/**
 * Notes > Mistakes: every miss (flashcard Again, wrong quiz, listening and grammar answers, low pronunciation
 * scores) lands here with the day, where it came from and what went wrong. Practice them in a short round,
 * mark them as learned, or clear the notebook.
 */
export function MistakesPage() {
  const { lang, progress, updateProgress } = useLang();
  const [round, setRound] = useState<Mistake[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const list = progress.mistakes;
  const days = groupByDay(list);

  const learned = (ids: string[]) => updateProgress((p) => ({ ...p, mistakes: removeMistakes(p.mistakes, ids) }));

  if (round) return <Practice items={round} onDone={() => setRound(null)} />;

  return (
    <section className="mistakes">
      <PageHeader title={<>Mistakes <span className="title-native" lang={lang.id}>{TITLE[lang.id]}</span></>}
        sub="Answers you missed collect here by themselves. Go over them now and then, and mark the ones you have got."
        actions={list.length > 0 && (
          <>
            <MotionButton className="btn primary" onClick={() => setRound(list.slice(0, ROUND))}><Play />Practice {Math.min(ROUND, list.length)}</MotionButton>
            <MotionButton className="btn ghost" onClick={() => setConfirmClear(true)}><Eraser />Clear</MotionButton>
          </>
        )} />

      {confirmClear && (
        <div className="banner warn" role="group" aria-label="Confirm clearing the notebook">
          <Eraser />
          <span className="banner-body">Remove all {list.length} {list.length === 1 ? 'entry' : 'entries'} from the notebook? Your flashcards and progress stay as they are.</span>
          <MotionButton className="btn small danger" onClick={() => { updateProgress((p) => ({ ...p, mistakes: [] })); setConfirmClear(false); }}>Clear notebook</MotionButton>
          <MotionButton className="btn small" onClick={() => setConfirmClear(false)}>Cancel</MotionButton>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon={<SealCheck />} title="No mistakes to go over">
          When you answer something wrong in flashcards, quizzes, listening, grammar or conjugation, or a pronunciation score is low, it is written here so you can come back to it.
        </EmptyState>
      ) : (
        <div className="mistake-days">
          {days.map(([day, items]) => (
            <section key={day} className="mistake-day" aria-labelledby={`md-${day}`}>
              <h2 id={`md-${day}`}>{longDate(day)}</h2>
              <div className="mistake-list" role="list">
                <AnimatePresence initial={false}>
                  {items.map((m) => (
                    <Reveal key={m.id} className="mistake" role="listitem">
                      <div className="mistake-item">
                        <span className={m.source === 'grammar' ? 'jp mistake-sentence' : 'jp mistake-word'} lang={lang.id}>{m.item}</span>
                        {m.reading && m.reading !== m.item && <span className="muted small" lang={lang.id}>{m.reading}</span>}
                      </div>
                      <dl className="mistake-facts">
                        <div><dt>Answer</dt><dd lang={answerInLang(m) ? lang.id : undefined}>{m.answer}</dd></div>
                        {m.given && <div><dt>You answered</dt><dd lang={m.source === 'conjugation' ? lang.id : undefined}>{m.given}</dd></div>}
                        {m.note && <div><dt>Note</dt><dd>{m.note}</dd></div>}
                      </dl>
                      <span className="mistake-source muted small">{SOURCE_LABEL[m.source]}{m.count > 1 ? `, missed ${m.count} times` : ''}</span>
                      <span className="mistake-actions">
                        <ListenButton m={m} />
                        <MotionButton className="icon-btn" onClick={() => learned([m.id])} aria-label={`Mark ${m.item} as learned`} title="Mark as learned"><Check /></MotionButton>
                      </span>
                    </Reveal>
                  ))}
                </AnimatePresence>
              </div>
            </section>
          ))}
          {list.length >= 500 && <p className="muted small">The notebook keeps your 500 most recent mistakes.</p>}
        </div>
      )}
    </section>
  );
}

function ListenButton({ m }: { m: Mistake }) {
  const text = speakable(m);
  return text ? <SpeakButton text={text} nativeKey={m.item} label="Listen" /> : null;
}

/** A short round: see the item, recall, reveal, then keep it or mark it as learned. */
function Practice({ items, onDone }: { items: Mistake[]; onDone: () => void }) {
  const { lang, updateProgress, logActivity } = useLang();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [cleared, setCleared] = useState(0);
  const m = items[i];

  const reveal = useCallback(() => { if (!shown) playSound('flip'); setShown(true); }, [shown]);
  const answer = useCallback((knew: boolean) => {
    if (!m || !shown) return;
    if (knew) { updateProgress((p) => ({ ...p, mistakes: removeMistakes(p.mistakes, [m.id]) })); setCleared((c) => c + 1); }
    playSound(knew ? 'correct' : 'wrong');
    logActivity({ reviews: 1 });
    setShown(false);
    setI((x) => x + 1);
  }, [m, shown, updateProgress, logActivity]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!m || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select')) return;
      if (e.code === 'Space' && !t?.closest('button, a[href], summary')) { e.preventDefault(); reveal(); return; }
      if (shown && e.key === '1') answer(false);
      if (shown && e.key === '2') answer(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [m, shown, reveal, answer]);

  if (!m) {
    return (
      <section>
        <PageHeader title="Practice done" />
        <EmptyState icon={<CheckCircle />} title={`You cleared ${cleared} of ${items.length}`}
          actions={<MotionButton className="btn" onClick={onDone}><ArrowLeft />Back to the notebook</MotionButton>}>
          {cleared === items.length ? 'Every one of them. They are out of the notebook.' : 'The ones you are still learning stay in the notebook for next time.'}
        </EmptyState>
      </section>
    );
  }

  return (
    <section>
      <MotionButton className="btn small ghost back-link" onClick={onDone}><ArrowLeft />Notebook</MotionButton>
      <PageHeader title="Practice your mistakes" />
      <div className="fc-stage">
        <div className="fc-meta"><span>{items.length - i} left</span><span>{SOURCE_LABEL[m.source]}</span></div>
        <div className="card raised flashcard" aria-live="polite">
          <Reveal key={m.id} className={`fc-front jp ${m.source === 'grammar' ? 'len-l' : [...m.item].length > 4 ? 'len-m' : ''}`} lang={lang.id}>{m.item}</Reveal>
          {m.note && m.source === 'grammar' && <p className="muted">{m.note}</p>}
          {shown && (
            <Reveal className="fc-back">
              <p className="meaning" lang={answerInLang(m) ? lang.id : undefined}>{m.answer}</p>
              {m.reading && m.reading !== m.item && <p className="muted" lang={lang.id}>{m.reading}</p>}
              {m.given && <p className="muted small">Last time you answered: {m.given}</p>}
              <ListenButton m={m} />
            </Reveal>
          )}
        </div>
        {!shown ? (
          <MotionButton className="btn primary large wide" onClick={reveal}>Show answer <kbd>Space</kbd></MotionButton>
        ) : (
          <div className="grades two" role="group" aria-label="Did you know it?">
            <MotionButton className="btn grade again" onClick={() => answer(false)} aria-keyshortcuts="1"><span className="g-label">Still learning</span><small>Keep it in the notebook</small><kbd>1</kbd></MotionButton>
            <MotionButton className="btn grade good" onClick={() => answer(true)} aria-keyshortcuts="2"><span className="g-label">I knew it</span><small>Mark as learned</small><kbd>2</kbd></MotionButton>
          </div>
        )}
      </div>
    </section>
  );
}
