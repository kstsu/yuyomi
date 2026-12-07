import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../../lib/store';
import { JAMO, JAMO_LEARNED_THRESHOLD, rrMatches, type JamoEntry, type JamoGroup } from '../jamo';
import { FINALS, INITIALS, VOWELS, compose, romanize } from '../hangul';
import { KO_STROKES } from '../strokes';
import { ArrowRight, CaretLeft, CaretRight, CheckCircle, XCircle } from '../../../components/icons';
import { PageHeader, PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { speak } from '../../../lib/tts';
import { AnimatePresence, MotionButton, RevealText } from '../../../components/motion';
import { playSound } from '../../../lib/sounds';

type Tab = 'letters' | 'quiz' | 'build' | 'write';
const GROUP_TITLE: Record<JamoGroup, string> = {
  consonant: 'Basic consonants (14)', vowel: 'Basic vowels (10)', double: 'Double (tense) consonants (5)', compound: 'Compound vowels (11)',
};

export function HangulTrainer() {
  const [tab, setTab] = useState<Tab>('letters');
  const [sel, setSel] = useState<JamoEntry>(JAMO[0]);
  return (
    <section>
      <PageHeader title="Hangul trainer" sub={<>Learn the Korean alphabet, <span lang="ko">한글</span>. Pick a letter to hear it and see how it is written.</>} />
      <div className="tabs" role="tablist">
        {([['letters', 'Letters'], ['quiz', 'Quiz'], ['build', 'Build syllables'], ['write', 'Write']] as [Tab, string][]).map(([t, l]) => (
          <MotionButton key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>{l}</MotionButton>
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
      <div className="glyph" lang="ko">{e.jamo}</div>
      <p className="romaji big">{e.rr[0]}</p>
      <p className="muted">Name: <span lang="ko">{e.name}</span></p>
      {e.note && <p className="small">{e.note}</p>}
      <div className="row center">
        <span>Sound: <span lang="ko">{e.sound}</span></span><SpeakButton text={e.sound} />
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
        <p className="lead intro">Hangul is an alphabet: each block is one syllable built from letters, so 가 = ㄱ (g) + ㅏ (a). Learn the 14 basic consonants and 10 basic vowels first. Most people can read hangul within a few days.</p>
        {(['consonant', 'vowel', 'double', 'compound'] as JamoGroup[]).map((g) => (
          <div key={g} className="kana-section">
            <h3>{GROUP_TITLE[g]}</h3>
            <div className="kana-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)' }}>
              {JAMO.filter((j) => j.group === g).map((j) => (
                <MotionButton key={j.jamo} lang="ko" className={`kana-cell ${sel.jamo === j.jamo ? 'sel' : ''} ${(progress.script[j.jamo]?.correct ?? 0) >= JAMO_LEARNED_THRESHOLD ? 'learned' : ''}`}
                  onClick={() => { onSelect(j); speak(j.sound); }} aria-label={`${j.jamo} ${j.rr[0]}${(progress.script[j.jamo]?.correct ?? 0) >= JAMO_LEARNED_THRESHOLD ? ', learned' : ''}`} aria-pressed={sel.jamo === j.jamo}>
                  <span className="jp">{j.jamo}</span><small>{j.rr[0]}</small>
                </MotionButton>
              ))}
            </div>
          </div>
        ))}
        <p className="tile-note"><i aria-hidden="true" />A green border means learned: you answered it correctly {JAMO_LEARNED_THRESHOLD} or more times in quizzes.</p>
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
  const { progress, updateProgress, logActivity, logMistake } = useLang();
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
  const submit = (ok: boolean, given: string) => {
    if (!item || fb) return;
    updateProgress((p) => {
      const cur = p.script[item.jamo] ?? { seen: 0, correct: 0 };
      return { ...p, script: { ...p.script, [item.jamo]: { seen: cur.seen + 1, correct: Math.max(0, cur.correct + (ok ? 1 : -1)) } } };
    });
    const reachesLearned = ok && (progress.script[item.jamo]?.correct ?? 0) + 1 === JAMO_LEARNED_THRESHOLD;
    logActivity({ reviews: 1 }, reachesLearned ? [item.jamo] : undefined);
    if (ok) setScore((s) => s + 1);
    playSound(ok ? 'correct' : 'wrong');
    if (!ok) logMistake({ source: 'quiz', item: item.jamo, answer: item.rr.join(' / '), given: given.trim() || undefined, note: mode === 'j2r' ? 'Letter to sound' : `Pick the letter for "${item.rr[0]}"` });
    setFb({ ok });
    speak(item.sound);
  };
  const next = () => { setFb(null); setAnswer(''); if (round && i + 1 >= round.length) logActivity({ lessons: 1 }); setI(i + 1); };

  if (!round) return (
    <div className="card">
      <h2>Letter quiz</h2>
      <p className="muted">Ten questions. Letters you miss come back more often.</p>
      <fieldset className="row"><legend>Letters to include</legend>
        {(Object.keys(GROUP_TITLE) as JamoGroup[]).map((g) => (
          <label key={g} className="check"><input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups((gs) => e.target.checked ? [...gs, g] : gs.filter((x) => x !== g))} /> {GROUP_TITLE[g]}</label>
        ))}
      </fieldset>
      <fieldset className="row"><legend>Question type</legend>
        <label className="check"><input type="radio" checked={mode === 'j2r'} onChange={() => setMode('j2r')} /> See the letter, type its sound</label>
        <label className="check"><input type="radio" checked={mode === 'r2j'} onChange={() => setMode('r2j')} /> See the sound, pick the letter</label>
      </fieldset>
      {!pool.length && <p className="field-error" role="alert">Choose at least one group of letters.</p>}
      <MotionButton className="btn primary" onClick={start} disabled={!pool.length}>Start 10 questions</MotionButton>
    </div>
  );
  if (!item) return (
    <div className="card quiz">
      <p className="quiz-meta">Round complete</p>
      <p className="big">{score} / {round.length}</p>
      <p>{score === round.length ? 'Perfect score.' : 'Good work. The ones you missed will come up more often.'}</p>
      <div className="row center"><MotionButton className="btn primary" onClick={start}>Another round</MotionButton><MotionButton className="btn" onClick={() => setRound(null)}>Change quiz options</MotionButton></div>
    </div>
  );
  return (
    <div className="card quiz">
      <p className="quiz-meta">Question {i + 1} of {round.length}. Score: {score}</p>
      {mode === 'j2r' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (fb) next(); else submit(rrMatches(item, answer), answer); }}>
          <div className="quiz-prompt" lang="ko">{item.jamo}</div>
          <label className="field" htmlFor="jamo-answer"><span className="field-label">Type its sound in Latin letters</span></label>
          <input id="jamo-answer" autoFocus className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="for example: g, eo, ng" readOnly={!!fb} autoComplete="off" />
          <MotionButton className="btn primary" type="submit">{fb ? <>Next<ArrowRight /></> : 'Check'}</MotionButton>
        </form>
      ) : (
        <>
          <div className="quiz-prompt latin">{item.rr[0]}</div>
          <div className="options">
            {options.map((o) => <MotionButton key={o.jamo} lang="ko" className={`btn option ${fb && o.jamo === item.jamo ? 'right' : ''}`} disabled={!!fb} onClick={() => submit(o.jamo === item.jamo, o.jamo)}>{o.jamo}</MotionButton>)}
          </div>
          {fb && <MotionButton className="btn primary" autoFocus onClick={next}>Next<ArrowRight /></MotionButton>}
        </>
      )}
      <AnimatePresence>{fb && <RevealText key="fb" className={`feedback ${fb.ok ? 'ok' : 'bad'}`} role="status">{fb.ok ? <><CheckCircle />Correct</> : <><XCircle />Not quite. It is <span lang="ko">{item.jamo}</span> = {item.rr.join(' / ')}, as in <span lang="ko">{item.sound}</span>.</>}</RevealText>}</AnimatePresence>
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
        {list.map((x) => <MotionButton key={x || 'none'} lang={x ? 'ko' : undefined} aria-pressed={cur === x} className={`btn small ${cur === x ? 'primary' : ''}`} onClick={() => set(x)}>{x || 'None'}</MotionButton>)}
      </div>
    </div>
  );
  return (
    <div className="kana-layout">
      <div className="card">
        <p className="prose">Every syllable block is a <b>first consonant</b> + a <b>vowel</b> + an optional <b>final consonant</b> (<span lang="ko">받침</span>, batchim). A vowel is never written alone: the silent ㅇ takes the first spot, so 아 = ㅇ + ㅏ.</p>
        {pick(INITIALS, l, setL, 'First consonant')}
        {pick(VOWELS, v, setV, 'Vowel')}
        {pick(FINALS, t, setT, 'Final consonant (optional)')}
      </div>
      <aside className="card kana-detail">
        <div className="glyph" lang="ko">{syl}</div>
        {state.settings.showRomaji && <p className="romaji big">{romanize(syl)}</p>}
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
        <div className="write-head">
          <MotionButton className="btn small" onClick={() => onSelect(JAMO[(idx - 1 + JAMO.length) % JAMO.length])}><CaretLeft />Previous</MotionButton>
          <h2><span lang="ko">{sel.jamo}</span> <small className="romaji">{sel.rr[0]}</small></h2>
          <MotionButton className="btn small" onClick={() => onSelect(JAMO[(idx + 1) % JAMO.length])}>Next<CaretRight /></MotionButton>
        </div>
        <DrawingCanvas char={sel.jamo} data={KO_STROKES} onComplete={() => logActivity({ reviews: 1 })} />
      </div>
      <aside className="card kana-detail">
        <h3>Stroke order</h3>
        <StrokeOrder text={sel.jamo} data={KO_STROKES} size={160} />
        <p className="muted small">Hangul is written from top to bottom and left to right. ㅇ is drawn counter-clockwise, starting at the top.</p>
      </aside>
    </div>
  );
}
