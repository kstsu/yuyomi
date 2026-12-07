import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../../lib/store';
import { JAMO, JAMO_LEARNED_THRESHOLD, rrMatches, type JamoEntry, type JamoGroup } from '../jamo';
import { FINALS, INITIALS, VOWELS, compose, romanize } from '../hangul';
import { KO_STROKES } from '../strokes';
import { PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { speak } from '../../../lib/tts';

type Tab = 'letters' | 'quiz' | 'build' | 'write';
const GROUP_TITLE: Record<JamoGroup, string> = {
  consonant: 'Basic consonants (14)', vowel: 'Basic vowels (10)', double: 'Double (tense) consonants (5)', compound: 'Compound vowels (11)',
};

export function HangulTrainer() {
  const [tab, setTab] = useState<Tab>('letters');
  const [sel, setSel] = useState<JamoEntry>(JAMO[0]);
  return (
    <section>
      <h1>Hangul trainer <span className="muted small" lang="ko">한글</span></h1>
      <div className="tabs" role="tablist">
        {([['letters', 'Letters'], ['quiz', 'Quiz'], ['build', 'Build syllables'], ['write', 'Write']] as [Tab, string][]).map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>{l}</button>
        ))}
      </div>
      {tab === 'letters' && <Letters sel={sel} onSelect={setSel} />}
      {tab === 'quiz' && <Quiz />}
      {tab === 'build' && <Builder />}
      {tab === 'write' && <Write sel={sel} onSelect={setSel} />}
    </section>
  );
}

function Detail({ e }: { e: JamoEntry }) {
  return (
    <aside className="card kana-detail">
      <div className="jp xxl" lang="ko">{e.jamo}</div>
      <div className="romaji big">{e.rr[0]}</div>
      <p className="muted" lang="ko">Name: {e.name}</p>
      {e.note && <p className="small">{e.note}</p>}
      <div className="row center">
        <span lang="ko">Sound: {e.sound}</span><SpeakButton text={e.sound} />
        <PracticeButton text={e.sound} reading={e.sound} />
      </div>
      <StrokeOrder text={e.jamo} data={KO_STROKES} size={140} />
    </aside>
  );
}

function Letters({ sel, onSelect }: { sel: JamoEntry; onSelect: (e: JamoEntry) => void }) {
  const { progress } = useLang();
  return (
    <div className="kana-layout">
      <div>
        <p className="lead">Hangul is an alphabet: each block (syllable) is built from letters. 가 = ㄱ (g) + ㅏ (a). Learn the 14 basic consonants and 10 basic vowels first — most people can read hangul within a few days.</p>
        {(['consonant', 'vowel', 'double', 'compound'] as JamoGroup[]).map((g) => (
          <div key={g} className="kana-section">
            <h3>{GROUP_TITLE[g]}</h3>
            <div className="kana-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {JAMO.filter((j) => j.group === g).map((j) => (
                <button key={j.jamo} lang="ko" className={`kana-cell ${sel.jamo === j.jamo ? 'sel' : ''} ${(progress.script[j.jamo]?.correct ?? 0) >= JAMO_LEARNED_THRESHOLD ? 'learned' : ''}`}
                  onClick={() => { onSelect(j); speak(j.sound); }} aria-label={`${j.jamo} ${j.rr[0]}`}>
                  <span className="jp">{j.jamo}</span><small>{j.rr[0]}</small>
                </button>
              ))}
            </div>
          </div>
        ))}
        <p className="muted small">Green border = learned (answered correctly {JAMO_LEARNED_THRESHOLD}+ times in quizzes).</p>
      </div>
      <Detail e={sel} />
    </div>
  );
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

function Quiz() {
  const { progress, updateProgress, logActivity } = useLang();
  const [groups, setGroups] = useState<JamoGroup[]>(['consonant', 'vowel']);
  const [mode, setMode] = useState<'j2r' | 'r2j'>('j2r');
  const pool = useMemo(() => JAMO.filter((j) => groups.includes(j.group)), [groups]);
  const [round, setRound] = useState<JamoEntry[] | null>(null);
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState('');
  const [fb, setFb] = useState<{ ok: boolean } | null>(null);
  const [score, setScore] = useState(0);

  const start = () => {
    const w = shuffle(pool).sort((a, b) => (progress.script[a.jamo]?.correct ?? 0) - (progress.script[b.jamo]?.correct ?? 0));
    setRound(shuffle(w.slice(0, Math.min(10, w.length)))); setI(0); setScore(0); setFb(null); setAnswer('');
  };
  const item = round?.[i];
  const options = useMemo(() => item ? shuffle([item, ...shuffle(pool.filter((p) => p.jamo !== item.jamo)).slice(0, 3)]) : [], [item, pool]);
  const submit = (ok: boolean) => {
    if (!item || fb) return;
    updateProgress((p) => {
      const cur = p.script[item.jamo] ?? { seen: 0, correct: 0 };
      return { ...p, script: { ...p.script, [item.jamo]: { seen: cur.seen + 1, correct: Math.max(0, cur.correct + (ok ? 1 : -1)) } } };
    });
    logActivity({ reviews: 1 });
    if (ok) setScore((s) => s + 1);
    setFb({ ok });
    speak(item.sound);
  };
  const next = () => { setFb(null); setAnswer(''); if (round && i + 1 >= round.length) logActivity({ lessons: 1 }); setI(i + 1); };

  if (!round) return (
    <div className="card">
      <h2>Letter quiz</h2>
      <fieldset className="row"><legend>Include</legend>
        {(Object.keys(GROUP_TITLE) as JamoGroup[]).map((g) => (
          <label key={g} className="check"><input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups((gs) => e.target.checked ? [...gs, g] : gs.filter((x) => x !== g))} /> {GROUP_TITLE[g]}</label>
        ))}
      </fieldset>
      <fieldset className="row"><legend>Mode</legend>
        <label className="check"><input type="radio" checked={mode === 'j2r'} onChange={() => setMode('j2r')} /> Letter → romanization (type)</label>
        <label className="check"><input type="radio" checked={mode === 'r2j'} onChange={() => setMode('r2j')} /> Romanization → letter (choose)</label>
      </fieldset>
      <button className="btn primary" onClick={start} disabled={!pool.length}>Start 10 questions</button>
    </div>
  );
  if (!item) return (
    <div className="card center">
      <p className="big">{score} / {round.length}</p>
      <button className="btn primary" onClick={start}>Another round</button> <button className="btn" onClick={() => setRound(null)}>Change settings</button>
    </div>
  );
  return (
    <div className="card quiz">
      <p className="muted">Question {i + 1} / {round.length} · Score {score}</p>
      {mode === 'j2r' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (fb) next(); else submit(rrMatches(item, answer)); }}>
          <div className="jp xxl center" lang="ko">{item.jamo}</div>
          <input autoFocus className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="e.g. g, eo, ng" aria-label="Romanization" readOnly={!!fb} />
          <button className="btn primary" type="submit">{fb ? 'Next (Enter)' : 'Check'}</button>
        </form>
      ) : (
        <>
          <div className="romaji xxl center">{item.rr[0]}</div>
          <div className="options">
            {options.map((o) => <button key={o.jamo} lang="ko" className={`btn option ${fb && o.jamo === item.jamo ? 'right' : ''}`} disabled={!!fb} onClick={() => submit(o.jamo === item.jamo)}>{o.jamo}</button>)}
          </div>
          {fb && <button className="btn primary" autoFocus onClick={next}>Next</button>}
        </>
      )}
      {fb && <p className={fb.ok ? 'ok' : 'bad'} role="status">{fb.ok ? 'Correct!' : `It's ${item.jamo} = ${item.rr.join(' / ')} (as in ${item.sound})`}</p>}
    </div>
  );
}

function Builder() {
  const { state } = useApp();
  const [l, setL] = useState('ㅎ');
  const [v, setV] = useState('ㅏ');
  const [t, setT] = useState('ㄴ');
  const syl = compose({ l, v, t });
  const pick = (list: string[], cur: string, set: (x: string) => void, label: string) => (
    <div>
      <h3>{label}</h3>
      <div className="jamo-pick" role="group" aria-label={label}>
        {list.map((x) => <button key={x || 'none'} lang="ko" className={`btn small ${cur === x ? 'primary' : ''}`} onClick={() => set(x)}>{x || '—'}</button>)}
      </div>
    </div>
  );
  return (
    <div className="kana-layout">
      <div className="card">
        <p>Every syllable block = <b>initial consonant</b> + <b>vowel</b> + optional <b>final consonant</b> (받침, batchim). A syllable never starts with a vowel sound written alone — the silent ㅇ fills the spot: 아 = ㅇ + ㅏ.</p>
        {pick(INITIALS, l, setL, '1. Initial consonant')}
        {pick(VOWELS, v, setV, '2. Vowel')}
        {pick(FINALS, t, setT, '3. Final consonant (optional)')}
      </div>
      <aside className="card kana-detail">
        <div className="jp xxl" lang="ko">{syl}</div>
        {state.settings.showRomaji && <div className="romaji big">{romanize(syl)}</div>}
        <p className="muted" lang="ko">{l} + {v}{t ? ` + ${t}` : ''}</p>
        <div className="row center"><SpeakButton text={syl} /><PracticeButton text={syl} reading={syl} /></div>
      </aside>
    </div>
  );
}

function Write({ sel, onSelect }: { sel: JamoEntry; onSelect: (e: JamoEntry) => void }) {
  const { logActivity } = useLang();
  const idx = JAMO.indexOf(sel);
  return (
    <div className="kana-layout">
      <div className="card">
        <div className="row between">
          <button className="btn small" onClick={() => onSelect(JAMO[(idx - 1 + JAMO.length) % JAMO.length])}>‹ Prev</button>
          <h2 lang="ko">{sel.jamo} <small className="romaji">{sel.rr[0]}</small></h2>
          <button className="btn small" onClick={() => onSelect(JAMO[(idx + 1) % JAMO.length])}>Next ›</button>
        </div>
        <DrawingCanvas char={sel.jamo} data={KO_STROKES} onComplete={() => logActivity({ reviews: 1 })} />
      </div>
      <aside className="card kana-detail">
        <h3>Stroke order</h3>
        <StrokeOrder text={sel.jamo} data={KO_STROKES} size={160} />
        <p className="muted small">Hangul is written top to bottom, left to right. ㅇ is drawn counter-clockwise from the top.</p>
      </aside>
    </div>
  );
}
