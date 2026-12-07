import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { ArrowRight, CaretLeft, CheckCircle, XCircle } from '../../components/icons';
import { PageHeader, SpeakButton } from '../../components/common';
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
      <PageHeader title="Grammar" sub="Short lessons, in order. Read the explanation, listen to the examples, then take the quiz. One lesson a day is a great pace." />
      <ol className="lesson-list">
        {lang.grammar.map((l, n) => {
          const done = progress.grammar[l.id];
          return (
            <li key={l.id}>
              <button className="lesson-item" onClick={() => setOpenId(l.id)}>
                <span className="lesson-num">{n + 1}</span>
                <span lang={lang.id}>{l.title}</span>
                {done ? <span className="chip ok">Best {done.best}%</span> : <span />}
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
    <section className="lesson">
      <button className="btn small ghost back-link" onClick={onBack}><CaretLeft />All lessons</button>
      <PageHeader title={lesson.title} titleLang={lang.id} />
      <p className="pattern" lang={lang.id}>{lesson.pattern}</p>
      <p className="explain">{lesson.explanation}</p>
      <h2 className="examples-title">Examples</h2>
      <div className="examples">
        {lesson.examples.map((e) => (
          <div key={e.ja} className="example">
            <div className="row"><span className="jp" lang={lang.id}>{e.ja}</span><SpeakButton text={e.ja} credit /></div>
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
            <p className="muted">{correct === quiz.length ? 'Perfect score.' : 'Read the examples again, then try once more.'}</p>
            <div className="row center"><button className="btn" onClick={restart}>Try again</button><button className="btn primary" onClick={onNext}>Next lesson<ArrowRight /></button></div>
          </>
        ) : (
          <>
            <p className="quiz-meta">Question {i + 1} of {quiz.length}. Fill in the blank.</p>
            <p className="quiz-sentence" lang={lang.id}>{q.q}</p>
            <p className="muted">{q.en}</p>
            <div className="options">
              {options.map((o) => (
                <button key={o} lang={lang.id} className={`btn option ${picked && o === q.answer ? 'right' : ''} ${picked === o && o !== q.answer ? 'wrong' : ''}`} onClick={() => pick(o)} disabled={!!picked}>{o}</button>
              ))}
            </div>
            {picked && (
              <>
                <p className={`feedback ${picked === q.answer ? 'ok' : 'bad'}`} role="status">{picked === q.answer ? <><CheckCircle />Correct</> : <><XCircle />Not quite. The answer is <span lang={lang.id}>{q.answer}</span>.</>}</p>
                <div><button className="btn primary" autoFocus onClick={next}>{i + 1 < quiz.length ? <>Next<ArrowRight /></> : 'Finish'}</button></div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
