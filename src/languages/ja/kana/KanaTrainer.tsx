import { useMemo, useState } from 'react';
import { useLang } from '../../../lib/store';
import { BASIC_ROWS, COMBO_ROWS, DAKUTEN_ROWS, allKana, convert, romajiMatches, romajiOf, type KanaEntry, type KanaGroup, type Script } from '../kana';
import { KANA_LEARNED_THRESHOLD } from '../progress';
import { JA_STROKES } from '../strokes';
import { ArrowRight, CaretLeft, CaretRight, CheckCircle, XCircle } from '../../../components/icons';
import { PageHeader, PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { speak } from '../../../lib/tts';
import { AnimatePresence, MotionButton, RevealText } from '../../../components/motion';
import { playSound } from '../../../lib/sounds';

type Tab = 'table' | 'quiz' | 'write';

export function KanaTrainer() {
  const [script, setScript] = useState<Script>('hiragana');
  const [tab, setTab] = useState<Tab>('table');
  const [selected, setSelected] = useState<string>(convert('あ', 'hiragana'));

  const changeScript = (s: Script) => { setScript(s); setSelected(convert('あ', s)); };

  return (
    <section>
      <PageHeader title="Kana trainer" sub="Learn to read and write hiragana and katakana. Pick a character to hear it and see how it is written."
        actions={
          <div className="seg" role="group" aria-label="Script">
            <MotionButton kind="tab" className={script === 'hiragana' ? 'active' : ''} onClick={() => changeScript('hiragana')}><span lang="ja">ひらがな</span> Hiragana</MotionButton>
            <MotionButton kind="tab" className={script === 'katakana' ? 'active' : ''} onClick={() => changeScript('katakana')}><span lang="ja">カタカナ</span> Katakana</MotionButton>
          </div>
        } />
      <div className="tabs" role="tablist">
        {(['table', 'quiz', 'write'] as Tab[]).map((t) => (
          <MotionButton key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>
            {t === 'table' ? 'Table' : t === 'quiz' ? 'Quiz' : 'Write'}
          </MotionButton>
        ))}
      </div>
      {tab === 'table' && <KanaTable script={script} selected={selected} onSelect={setSelected} />}
      {tab === 'quiz' && <KanaQuiz script={script} />}
      {tab === 'write' && <KanaWrite script={script} selected={selected} onSelect={setSelected} />}
    </section>
  );
}

function KanaTable({ script, selected, onSelect }: { script: Script; selected: string; onSelect: (k: string) => void }) {
  const { progress } = useLang();
  const section = (title: string, rows: [string, string[]][], cols: number) => (
    <div className="kana-section">
      <h3>{title}</h3>
      <div className="kana-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {rows.flatMap(([row, cells]) => cells.map((c, i) => {
          if (!c) return <div key={row + i} className="kana-cell empty" />;
          const k = convert(c, script);
          const learned = (progress.script[k]?.correct ?? 0) >= KANA_LEARNED_THRESHOLD;
          return (
            <MotionButton key={row + i} className={`kana-cell ${selected === k ? 'sel' : ''} ${learned ? 'learned' : ''}`}
              onClick={() => { onSelect(k); speak(k); }} aria-label={`${k} ${romajiOf(c)}${learned ? ', learned' : ''}`} aria-pressed={selected === k}>
              <span className="jp" lang="ja">{k}</span><small>{romajiOf(c)}</small>
            </MotionButton>
          );
        }))}
      </div>
    </div>
  );
  return (
    <div className="kana-layout">
      <div>
        {section('Basic sounds (gojūon)', BASIC_ROWS, 5)}
        {section('Voiced sounds: dakuten ゛ and handakuten ゜', DAKUTEN_ROWS, 5)}
        {section('Combined sounds (yōon)', COMBO_ROWS, 3)}
        <p className="tile-note"><i aria-hidden="true" />A green border means learned: you answered it correctly {KANA_LEARNED_THRESHOLD} or more times in quizzes.</p>
      </div>
      <aside className="card kana-detail">
        <div className="glyph" lang="ja">{selected}</div>
        <p className="romaji big">{romajiOf(selected)}</p>
        <div className="row center"><SpeakButton text={selected} /><PracticeButton text={selected} reading={selected} /></div>
        <StrokeOrder text={selected} data={JA_STROKES} size={140} />
      </aside>
    </div>
  );
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

function KanaQuiz({ script }: { script: Script }) {
  const { progress, updateProgress, logActivity, logMistake } = useLang();
  const [groups, setGroups] = useState<KanaGroup[]>(['basic']);
  const [mode, setMode] = useState<'k2r' | 'r2k'>('k2r');
  const pool = useMemo(() => allKana(script).filter((k) => groups.includes(k.group)), [script, groups]);
  const [round, setRound] = useState<KanaEntry[] | null>(null);
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; correct: string } | null>(null);
  const [score, setScore] = useState(0);

  // Weight toward kana the learner gets wrong / hasn't seen.
  const startRound = () => {
    const weighted = shuffle(pool).sort((a, b) => (progress.script[a.kana]?.correct ?? 0) - (progress.script[b.kana]?.correct ?? 0));
    setRound(shuffle(weighted.slice(0, Math.min(10, weighted.length))));
    setI(0); setScore(0); setFeedback(null); setAnswer('');
  };

  const item = round?.[i];
  const options = useMemo(() => item ? shuffle([item, ...shuffle(pool.filter((p) => p.kana !== item.kana)).slice(0, 3)]) : [], [item, pool]);

  const submit = (given: string) => {
    if (!item || feedback) return;
    const ok = mode === 'k2r' ? romajiMatches(item.romaji, given) : given === item.kana;
    updateProgress((p) => {
      const cur = p.script[item.kana] ?? { seen: 0, correct: 0 };
      return { ...p, script: { ...p.script, [item.kana]: { seen: cur.seen + 1, correct: Math.max(0, cur.correct + (ok ? 1 : -1)) } } };
    });
    const reachesLearned = ok && (progress.script[item.kana]?.correct ?? 0) + 1 === KANA_LEARNED_THRESHOLD;
    logActivity({ reviews: 1 }, reachesLearned ? [item.kana] : undefined);
    if (ok) setScore((x) => x + 1);
    playSound(ok ? 'correct' : 'wrong');
    if (!ok) logMistake({ source: 'quiz', item: item.kana, answer: item.romaji, given: given.trim() || undefined, note: mode === 'k2r' ? 'Kana to romaji' : `Pick the kana for "${item.romaji}"` });
    setFeedback({ ok, correct: mode === 'k2r' ? item.romaji : item.kana });
    speak(item.kana);
  };
  const next = () => {
    setFeedback(null); setAnswer('');
    if (round && i + 1 >= round.length) logActivity({ lessons: 1 });
    setI((x) => x + 1);
  };

  if (!round) {
    return (
      <div className="card">
        <h2>Recognition quiz</h2>
        <p className="muted">Ten questions. Characters you miss come back more often.</p>
        <fieldset className="row"><legend>Characters to include</legend>
          {(['basic', 'dakuten', 'combo'] as KanaGroup[]).map((g) => (
            <label key={g} className="check"><input type="checkbox" checked={groups.includes(g)}
              onChange={(e) => setGroups((gs) => e.target.checked ? [...gs, g] : gs.filter((x) => x !== g))} /> {g === 'basic' ? 'Basic sounds' : g === 'dakuten' ? 'Voiced sounds' : 'Combined sounds'}</label>
          ))}
        </fieldset>
        <fieldset className="row"><legend>Question type</legend>
          <label className="check"><input type="radio" checked={mode === 'k2r'} onChange={() => setMode('k2r')} /> See kana, type romaji</label>
          <label className="check"><input type="radio" checked={mode === 'r2k'} onChange={() => setMode('r2k')} /> See romaji, pick the kana</label>
        </fieldset>
        {!pool.length && <p className="field-error" role="alert">Choose at least one group of characters.</p>}
        <MotionButton className="btn primary" onClick={startRound} disabled={!pool.length}>Start 10 questions</MotionButton>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="card quiz">
        <p className="quiz-meta">Round complete</p>
        <p className="big">{score} / {round.length}</p>
        <p>{score === round.length ? 'Perfect score.' : 'Good work. The ones you missed will come up more often.'}</p>
        <div className="row center"><MotionButton className="btn primary" onClick={startRound}>Another round</MotionButton><MotionButton className="btn" onClick={() => setRound(null)}>Change quiz options</MotionButton></div>
      </div>
    );
  }

  return (
    <div className="card quiz">
      <p className="quiz-meta">Question {i + 1} of {round.length}. Score: {score}</p>
      {mode === 'k2r' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (feedback) next(); else submit(answer); }}>
          <div className="quiz-prompt" lang="ja">{item.kana}</div>
          <label className="field" htmlFor="kana-answer"><span className="field-label">Type it in romaji</span></label>
          <input id="kana-answer" autoFocus className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="for example: ka" readOnly={!!feedback} autoComplete="off" />
          <MotionButton className="btn primary" type="submit">{feedback ? <>Next<ArrowRight /></> : 'Check'}</MotionButton>
        </form>
      ) : (
        <>
          <div className="quiz-prompt latin">{item.romaji}</div>
          <div className="options">
            {options.map((o) => (
              <MotionButton key={o.kana} lang="ja" className={`btn option jp ${feedback && o.kana === item.kana ? 'right' : ''}`} onClick={() => submit(o.kana)} disabled={!!feedback}>{o.kana}</MotionButton>
            ))}
          </div>
          {feedback && <MotionButton className="btn primary" autoFocus onClick={next}>Next<ArrowRight /></MotionButton>}
        </>
      )}
      <AnimatePresence>{feedback && <RevealText key="fb" className={`feedback ${feedback.ok ? 'ok' : 'bad'}`} role="status">{feedback.ok ? <><CheckCircle />Correct</> : <><XCircle />Not quite. The answer is {feedback.correct}.</>}</RevealText>}</AnimatePresence>
    </div>
  );
}

function KanaWrite({ script, selected, onSelect }: { script: Script; selected: string; onSelect: (k: string) => void }) {
  const { logActivity } = useLang();
  const singles = allKana(script).filter((k) => k.group !== 'combo');
  const idx = singles.findIndex((k) => k.kana === selected);
  const cur = singles[idx >= 0 ? idx : 0];
  return (
    <div className="kana-layout">
      <div className="card">
        <div className="write-head">
          <MotionButton className="btn small" onClick={() => onSelect(singles[(idx - 1 + singles.length) % singles.length].kana)}><CaretLeft />Previous</MotionButton>
          <h2><span lang="ja">{cur.kana}</span> <small className="romaji">{cur.romaji}</small></h2>
          <MotionButton className="btn small" onClick={() => onSelect(singles[(idx + 1) % singles.length].kana)}>Next<CaretRight /></MotionButton>
        </div>
        <DrawingCanvas char={cur.kana} data={JA_STROKES} onComplete={() => logActivity({ reviews: 1 })} />
      </div>
      <aside className="card kana-detail">
        <h3>Stroke order</h3>
        <StrokeOrder text={cur.kana} data={JA_STROKES} size={160} />
        <p className="muted small">Follow the order and direction of the animation. Strokes usually go from top to bottom and left to right.</p>
      </aside>
    </div>
  );
}
