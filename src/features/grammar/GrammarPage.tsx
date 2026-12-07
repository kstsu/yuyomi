import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { SpeakButton } from '../../components/common';
import { dayKey } from '../../lib/dates';
import type { GrammarLesson } from '../../languages/types';

export function GrammarPage() {
  const { params } = useApp();
  const { lang, progress } = useLang();
  const [openId, setOpenId] = useState<string | null>(params.lessonId ?? null);
  const lesson = lang.grammar.find((l) => l.id === openId);
  if (lesson) return <Lesson lesson={lesson} onBack={() => setOpenId(null)} onNext={() => {
    const i = lang.grammar.indexOf(lesson);
    setOpenId(lang.grammar[i + 1]?.id ?? null);
  }} />;
  return (
    <section>
      <h1>Grammar</h1>
      <p className="lead">Short lessons in order. Read the explanation, listen to the examples, then take the quiz. One lesson a day is a great pace.</p>
      <ol className="lesson-list">
        {lang.grammar.map((l) => {
          const done = progress.grammar[l.id];
          return (
            <li key={l.id}>
              <button className="lesson-item" onClick={() => setOpenId(l.id)}>
                <span lang={lang.id}>{l.title}</span>
                {done ? <span className="chip ok">Best {done.best}%</span> : <span className="chip">New</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function shuffle<T>(a: T[]): T[] { return [...a].sort(() => Math.random() - 0.5); }

function Lesson({ lesson, onBack, onNext }: { lesson: GrammarLesson; onBack: () => void; onNext: () => void }) {
  const { state } = useApp();
  const { lang, updateProgress, logActivity } = useLang();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const quiz = lesson.quiz;
  const q = quiz[i];
  const options = useMemo(() => (q ? shuffle(q.options) : []), [q]);

  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    if (o === q.answer) setCorrect((c) => c + 1);
  };
  const next = () => {
    if (i + 1 < quiz.length) { setI(i + 1); setPicked(null); return; }
    const pct = Math.round((correct / quiz.length) * 100);
    updateProgress((p) => ({ ...p, grammar: { ...p.grammar, [lesson.id]: { best: Math.max(pct, p.grammar[lesson.id]?.best ?? 0), date: dayKey() } } }));
    logActivity({ lessons: 1 });
    setFinished(true);
  };
  const restart = () => { setI(0); setPicked(null); setCorrect(0); setFinished(false); };

  return (
    <section>
      <button className="btn small" onClick={onBack}>‹ All lessons</button>
      <h1 lang={lang.id}>{lesson.title}</h1>
      <div className="card">
        <p className="pattern" lang={lang.id}>{lesson.pattern}</p>
        <p>{lesson.explanation}</p>
        <h2>Examples</h2>
        {lesson.examples.map((e) => (
          <div key={e.ja} className="example">
            <div className="row"><span className="jp lg" lang={lang.id}>{e.ja}</span><SpeakButton text={e.ja} credit /></div>
            {state.settings.showRomaji && <div className="romaji">{e.r}</div>}
            <div className="muted">{e.en}</div>
          </div>
        ))}
      </div>
      <div className="card quiz">
        <h2>Quiz</h2>
        {finished ? (
          <>
            <p className="big">{correct} / {quiz.length}</p>
            <div className="row"><button className="btn" onClick={restart}>Try again</button><button className="btn primary" onClick={onNext}>Next lesson ›</button></div>
          </>
        ) : (
          <>
            <p className="muted">Question {i + 1} / {quiz.length} — fill in the blank</p>
            <p className="jp lg" lang={lang.id}>{q.q}</p>
            <p className="muted">{q.en}</p>
            <div className="options">
              {options.map((o) => (
                <button key={o} lang={lang.id} className={`btn option ${picked && o === q.answer ? 'right' : ''} ${picked === o && o !== q.answer ? 'wrong' : ''}`} onClick={() => pick(o)} disabled={!!picked}>{o}</button>
              ))}
            </div>
            {picked && (
              <>
                <p className={picked === q.answer ? 'ok' : 'bad'} role="status">{picked === q.answer ? 'Correct!' : `The answer is ${q.answer}.`}</p>
                <button className="btn primary" autoFocus onClick={next}>{i + 1 < quiz.length ? 'Next' : 'Finish'}</button>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
