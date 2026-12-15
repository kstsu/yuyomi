import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useApp, useLang } from '../../lib/store';
import { matchAnswer, type AnswerMatch } from '../../lib/answers';
import { playSound } from '../../lib/sounds';
import { ArrowClockwise, ArrowRight, CheckCircle, TextAa, WarningCircle, XCircle } from '../../components/icons';
import { EmptyState, JpText, LineSkeleton, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';
import { TypingInput } from '../typing/TypingInput';
import { loadEngine } from './engines';
import { choices, formsForStep, isWeak, pickQuestion, recordAnswer, type FormStats, type Question } from './drill';
import type { ConjugationEngine, FormDef, Step } from './types';
import './conjugation.css';

const STEPS: readonly { step: Step; label: string }[] = [
  { step: 1, label: 'Basics' },
  { step: 2, label: 'More forms' },
  { step: 3, label: 'All forms' },
];

type AnswerMode = 'choose' | 'type';

/** Loads the engine for the active language, then shows the drill. */
export function ConjugationPage() {
  const { lang } = useLang();
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; engine: ConjugationEngine | null } | null>(null);
  const key = `${lang.id}:${attempt}`;

  useEffect(() => {
    let live = true;
    loadEngine(lang.id, lang.vocab).then(
      (engine) => { if (live) setLoaded({ key, engine }); },
      () => { if (live) setLoaded({ key, engine: null }); },
    );
    return () => { live = false; };
  }, [lang, key]);

  const current = loaded?.key === key ? loaded : null;
  return (
    <section>
      <PageHeader title="Conjugation" sub="Change verbs and adjectives into the forms you use every day." />
      {!current ? (
        <div className="card quiz" aria-busy="true"><LineSkeleton lines={3} label="Loading the drill" /></div>
      ) : !current.engine ? (
        <div className="card">
          <EmptyState icon={<WarningCircle />} title="The drill could not load"
            actions={<MotionButton className="btn" onClick={() => setAttempt((a) => a + 1)}><ArrowClockwise />Try again</MotionButton>}>
            Your progress is safe. Try again, or restart the app if it keeps happening.
          </EmptyState>
        </div>
      ) : (
        <Drill key={lang.id} engine={current.engine} />
      )}
    </section>
  );
}

interface Round { question: Question; options: string[] }
interface Result { ok: boolean; match: AnswerMatch; given: string }

function makeRound(engine: ConjugationEngine, question: Question | null): Round | null {
  if (!question) return null;
  const answer = engine.conjugate(question.word, question.form.id);
  if (!answer) return null;
  return { question, options: choices(answer.reading, engine.distractors(question.word, question.form.id)) };
}

function Drill({ engine }: { engine: ConjugationEngine }) {
  const { state } = useApp();
  const { lang, progress, updateProgress, logActivity, logMistake } = useLang();
  const level = state.settings.level;
  const stats: FormStats = progress.conjugation ?? {};
  // Words from the learner's level come first; the rest only when a form has none at that level.
  const preferred = useMemo(() => new Set(lang.vocabFor(level).map((v) => v.id)), [lang, level]);

  const [step, setStep] = useState<Step>(1);
  // Beginners start with multiple choice; typing needs the forms to be familiar.
  const [mode, setMode] = useState<AnswerMode>(level === 'beginner' ? 'choose' : 'type');
  const [round, setRound] = useState(() => makeRound(engine, pickQuestion(engine, 1, stats, preferred, null)));
  const [input, setInput] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const next = (atStep: Step = step) => {
    setRound(makeRound(engine, pickQuestion(engine, atStep, stats, preferred, round?.question ?? null)));
    setResult(null);
    setInput('');
  };
  const chooseStep = (s: Step) => { setStep(s); next(s); };

  const stepForms = formsForStep(engine.forms, step);
  const answer = round ? engine.conjugate(round.question.word, round.question.form.id) : null;

  if (!round || !answer) {
    return (
      <div className="card">
        <EmptyState icon={<TextAa />} title="No words to practise here">
          None of the verbs or adjectives in the word list fit these forms. Try another set of forms.
        </EmptyState>
      </div>
    );
  }
  const { word, form } = round.question;

  const grade = (given: string, ok: boolean, match: AnswerMatch) => {
    playSound(ok ? 'correct' : 'wrong');
    setResult({ ok, match, given });
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    logActivity({ reviews: 1 });
    updateProgress((p) => ({ ...p, conjugation: recordAnswer(p.conjugation ?? {}, form.id, ok) }));
    if (!ok) {
      logMistake({
        source: 'conjugation', item: `${word.word}, ${form.label}`, reading: word.reading !== word.word ? word.reading : undefined,
        answer: answer.written, given: given.trim() || undefined,
        note: answer.reading !== answer.written ? `${answer.reading}. ${answer.rule}` : answer.rule,
      });
    }
  };

  const submitTyped = (e: FormEvent) => {
    e.preventDefault();
    if (result) { next(); return; }
    if (!input.trim()) return;
    const match = matchAnswer(input, answer.accepted, lang.id);
    // Spelling is what this drill tests, so a sound-alike spelling is a miss (Listening still accepts it).
    grade(input, match === 'exact', match);
  };

  return (
    <>
      <div className="conj-controls">
        <div className="tabs" role="group" aria-label="Forms to practise">
          {STEPS.map(({ step: s, label }) => (
            <MotionButton key={s} type="button" aria-pressed={step === s} className={step === s ? 'tab active' : 'tab'} onClick={() => chooseStep(s)}>{label}</MotionButton>
          ))}
        </div>
        <div className="seg" role="group" aria-label="How to answer">
          {([['choose', 'Choose'], ['type', 'Type']] as [AnswerMode, string][]).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'active' : ''} onClick={() => { setMode(m); setResult(null); setInput(''); }}>{label}</button>
          ))}
        </div>
      </div>

      <div className="card quiz">
        <p className="quiz-meta">Score: {score.right} of {score.total}</p>
        <p className="conj-form"><span className="conj-form-name">{form.label}</span><span className="muted">{form.hint}</span></p>
        <p className="conj-word"><JpText w={word.word} r={word.reading} size="xl" /></p>
        <p className="muted conj-meaning">{word.meaning}</p>

        {mode === 'type' ? (
          <form onSubmit={submitTyped}>
            <label className="field" htmlFor="conj-answer"><span className="field-label">Type the {form.label}</span></label>
            <TypingInput id="conj-answer" className="input" lang={lang.id} expected={answer.reading} value={input} onValueChange={setInput}
              readOnly={!!result} autoFocus placeholder={lang.id === 'ja' ? 'In kana or kanji' : 'In Hangul'} />
            <MotionButton className="btn primary" type="submit">{result ? <>Next<ArrowRight /></> : 'Check'}</MotionButton>
          </form>
        ) : (
          <div className="options vertical" role="group" aria-label={`Pick the ${form.label}`}>
            {round.options.map((o) => {
              const picked = result?.given === o;
              const right = !!result && o === answer.reading;
              return (
                <MotionButton key={o} lang={lang.id} className={`btn option ${right ? 'right' : picked && result?.ok === false ? 'wrong' : ''}`}
                  disabled={!!result} onClick={() => grade(o, o === answer.reading, o === answer.reading ? 'exact' : 'wrong')}>{o}</MotionButton>
              );
            })}
          </div>
        )}

        <AnimatePresence>
          {result && (
            <Reveal key="result" role="status" className="conj-result">
              <p className={`feedback ${result.ok ? 'ok' : 'bad'}`}>
                {result.ok ? <><CheckCircle />Correct</> : <><XCircle />{result.match === 'sound' ? 'Right sound, check the spelling:' : 'Not quite. Here is the answer:'}</>}
              </p>
              <p className="conj-answer"><JpText w={answer.written} r={answer.reading} size="lg" /></p>
              {!result.ok && result.given.trim() && <p className="muted small">You answered <span lang={lang.id}>{result.given.trim()}</span></p>}
              <p className="conj-rule"><span className="conj-group">{word.group}.</span> {answer.rule}</p>
              {mode === 'choose' && <MotionButton className="btn primary" autoFocus onClick={() => next()}>Next<ArrowRight /></MotionButton>}
            </Reveal>
          )}
        </AnimatePresence>
      </div>

      <FormScores forms={stepForms} stats={stats} />
    </>
  );
}

/** Score per form in the current set; forms answered wrong often are marked and asked more. */
function FormScores({ forms, stats }: { forms: readonly FormDef[]; stats: FormStats }) {
  return (
    <section className="conj-scores" aria-labelledby="conj-scores-title">
      <h2 id="conj-scores-title">Your forms</h2>
      <p className="muted small">Forms you miss come up more often.</p>
      <ul>
        {forms.map((f) => {
          const st = stats[f.id];
          return (
            <li key={f.id}>
              <span>{f.label}</span>
              <span className="muted">{st?.seen ? `${st.correct} of ${st.seen} right` : 'Not tried yet'}</span>
              {isWeak(st) && <span className="conj-weak">Needs practice</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
