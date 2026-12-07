import { useMemo, useState } from 'react';
import { useLang } from '../../../lib/store';
import { BASIC_ROWS, COMBO_ROWS, DAKUTEN_ROWS, allKana, convert, romajiMatches, romajiOf, type KanaEntry, type KanaGroup, type Script } from '../kana';
import { KANA_LEARNED_THRESHOLD } from '../progress';
import { JA_STROKES } from '../strokes';
import { PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { speak } from '../../../lib/tts';

type Tab = 'table' | 'quiz' | 'write';

export function KanaTrainer() {
  const [script, setScript] = useState<Script>('hiragana');
  const [tab, setTab] = useState<Tab>('table');
  const [selected, setSelected] = useState<string>(convert('あ', 'hiragana'));

  const changeScript = (s: Script) => { setScript(s); setSelected(convert('あ', s)); };

  return (
    <section>
      <h1>Kana trainer</h1>
      <div className="row between">
        <div className="tabs" role="tablist">
          {(['table', 'quiz', 'write'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>
              {t === 'table' ? 'Table' : t === 'quiz' ? 'Quiz' : 'Write'}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Script">
          <button className={script === 'hiragana' ? 'active' : ''} onClick={() => changeScript('hiragana')}>ひらがな</button>
          <button className={script === 'katakana' ? 'active' : ''} onClick={() => changeScript('katakana')}>カタカナ</button>
        </div>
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
            <button key={row + i} className={`kana-cell ${selected === k ? 'sel' : ''} ${learned ? 'learned' : ''}`}
              onClick={() => { onSelect(k); speak(k); }} aria-label={`${k} ${romajiOf(c)}`}>
              <span className="jp">{k}</span><small>{romajiOf(c)}</small>
            </button>
          );
        }))}
      </div>
    </div>
  );
  return (
    <div className="kana-layout">
      <div>
        {section('Basic (gojūon)', BASIC_ROWS, 5)}
        {section('Dakuten ゛ and handakuten ゜', DAKUTEN_ROWS, 5)}
        {section('Combinations (yōon)', COMBO_ROWS, 3)}
        <p className="muted small">Green border = learned (answered correctly {KANA_LEARNED_THRESHOLD}+ times in quizzes).</p>
      </div>
      <aside className="card kana-detail">
        <div className="jp xxl">{selected}</div>
        <div className="romaji big">{romajiOf(selected)}</div>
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
  const { progress, updateProgress, logActivity } = useLang();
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
    logActivity({ reviews: 1 });
    if (ok) setScore((x) => x + 1);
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
        <fieldset className="row"><legend>Include</legend>
          {(['basic', 'dakuten', 'combo'] as KanaGroup[]).map((g) => (
            <label key={g} className="check"><input type="checkbox" checked={groups.includes(g)}
              onChange={(e) => setGroups((gs) => e.target.checked ? [...gs, g] : gs.filter((x) => x !== g))} /> {g}</label>
          ))}
        </fieldset>
        <fieldset className="row"><legend>Mode</legend>
          <label className="check"><input type="radio" checked={mode === 'k2r'} onChange={() => setMode('k2r')} /> Kana → romaji (type)</label>
          <label className="check"><input type="radio" checked={mode === 'r2k'} onChange={() => setMode('r2k')} /> Romaji → kana (choose)</label>
        </fieldset>
        <button className="btn primary" onClick={startRound} disabled={!pool.length}>Start 10 questions</button>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="card center">
        <p className="big">{score} / {round.length}</p>
        <p>{score === round.length ? 'Perfect!' : 'Keep going — the ones you missed will come up more often.'}</p>
        <button className="btn primary" onClick={startRound}>Another round</button> <button className="btn" onClick={() => setRound(null)}>Change settings</button>
      </div>
    );
  }

  return (
    <div className="card quiz">
      <p className="muted">Question {i + 1} / {round.length} · Score {score}</p>
      {mode === 'k2r' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (feedback) next(); else submit(answer); }}>
          <div className="jp xxl center">{item.kana}</div>
          <input autoFocus className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="type romaji, e.g. ka" aria-label="Romaji answer" readOnly={!!feedback} />
          <button className="btn primary" type="submit">{feedback ? 'Next (Enter)' : 'Check'}</button>
        </form>
      ) : (
        <>
          <div className="romaji xxl center">{item.romaji}</div>
          <div className="options">
            {options.map((o) => (
              <button key={o.kana} className={`btn option jp ${feedback && o.kana === item.kana ? 'right' : ''}`} onClick={() => submit(o.kana)} disabled={!!feedback}>{o.kana}</button>
            ))}
          </div>
          {feedback && <button className="btn primary" autoFocus onClick={next}>Next</button>}
        </>
      )}
      {feedback && <p className={feedback.ok ? 'ok' : 'bad'} role="status">{feedback.ok ? 'Correct!' : `Not quite — it's ${feedback.correct}`}</p>}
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
        <div className="row between">
          <button className="btn small" onClick={() => onSelect(singles[(idx - 1 + singles.length) % singles.length].kana)}>‹ Prev</button>
          <h2 className="jp">{cur.kana} <small className="romaji">{cur.romaji}</small></h2>
          <button className="btn small" onClick={() => onSelect(singles[(idx + 1) % singles.length].kana)}>Next ›</button>
        </div>
        <DrawingCanvas char={cur.kana} data={JA_STROKES} onComplete={() => logActivity({ reviews: 1 })} />
      </div>
      <aside className="card kana-detail">
        <h3>Stroke order</h3>
        <StrokeOrder text={cur.kana} data={JA_STROKES} size={160} />
        <p className="muted small">Follow the numbered order and direction: generally top to bottom, left to right.</p>
      </aside>
    </div>
  );
}
