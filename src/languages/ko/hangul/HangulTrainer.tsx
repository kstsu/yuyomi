import { useMemo, useState, type ReactNode } from 'react';
import { useApp, useLang } from '../../../lib/store';
import { JAMO, JAMO_LEARNED_THRESHOLD, rrMatches, type JamoEntry, type JamoGroup } from '../jamo';
import { FINALS, INITIALS, VOWELS, compose, romanize } from '../hangul';
import { KO_STROKES } from '../strokes';
import { ArrowRight, CaretLeft, CaretRight, CheckCircle, XCircle } from '../../../components/icons';
import { PracticeButton, SpeakButton } from '../../../components/common';
import { SideNote, Split } from '../../../components/Split';
import { LetterPad } from '../../../components/LetterPad';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { speak } from '../../../lib/tts';
import { AnimatePresence, MotionButton, RevealText, TabItem } from '../../../components/motion';
import { playSound } from '../../../lib/sounds';

type Tab = 'letters' | 'quiz' | 'build' | 'write';
const GROUP_TITLE: Record<JamoGroup, string> = {
  consonant: 'Basic consonants (14)', vowel: 'Basic vowels (10)', double: 'Double (tense) consonants (5)', compound: 'Compound vowels (11)',
};

export function HangulTrainer() {
  const [tab, setTab] = useState<Tab>('letters');
  const [sel, setSel] = useState<JamoEntry>(JAMO[0]);
  const tabs = (
    <div className="tabs" role="tablist">
      {([['letters', 'Letters'], ['quiz', 'Quiz'], ['build', 'Build syllables'], ['write', 'Write']] as [Tab, string][]).map(([t, l]) => (
        <TabItem key={t} role="tab" aria-selected={tab === t} row="trainer" active={tab === t} onClick={() => setTab(t)}>{l}</TabItem>
      ))}
    </div>
  );
  return (
    <section>
      <h1 className="sr-only">Hangul trainer</h1>
      {tab === 'letters' && <Letters tabs={tabs} sel={sel} onSelect={setSel} />}
      {tab === 'quiz' && <Quiz tabs={tabs} />}
      {tab === 'build' && <Builder tabs={tabs} />}
      {tab === 'write' && <Write tabs={tabs} sel={sel} onSelect={setSel} />}
    </section>
  );
}

function Detail({ e }: { e: JamoEntry }) {
  const { logActivity } = useLang();
  return (
    <div className="detail">
      <LetterPad text={e.jamo} data={KO_STROKES} onDrawn={() => logActivity({ reviews: 1 })} />
      <div className="fc-reading"><span lang="ko">{e.name}</span><span>{e.rr[0]}</span><SpeakButton text={e.sound} /></div>
      {e.note && <p className="muted small">{e.note}</p>}
      <PracticeButton text={e.sound} reading={e.sound} />
    </div>
  );
}

/** `tabs` is the trainer's tab row, above each tab's content. */
interface TabProps { tabs: ReactNode }

function Letters({ tabs, sel, onSelect }: TabProps & { sel: JamoEntry; onSelect: (e: JamoEntry) => void }) {
  const { progress } = useLang();
  return (
    <Split top side={<Detail e={sel} />}>
        {tabs}
        <p className="muted small">Hangul is an alphabet: each block is one syllable built from letters, so 가 = ㄱ (g) + ㅏ (a). Learn the 14 basic consonants and 10 basic vowels first. Most people can read hangul within a few days.</p>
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
        <p className="tile-note"><i aria-hidden="true" />A line under a letter means learned: you answered it correctly {JAMO_LEARNED_THRESHOLD} or more times in quizzes.</p>
    </Split>
  );
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

function Quiz({ tabs }: TabProps) {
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
    <Split top side={<SideNote title="Letter quiz">Ten questions. Letters you miss come back more often.</SideNote>}>
      {tabs}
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
    </Split>
  );
  if (!item) return (
    <Split top side={<SideNote title={`${score} of ${round.length}`}>{score === round.length ? 'Perfect score.' : 'Good work. The ones you missed will come up more often.'}</SideNote>}>
      {tabs}
      <div className="row"><MotionButton className="btn primary" onClick={start}>Another round</MotionButton><MotionButton className="btn" onClick={() => setRound(null)}>Change quiz options</MotionButton></div>
    </Split>
  );
  return (
    <Split top className="quiz" side={mode === 'j2r' ? <div className="glyph" lang="ko">{item.jamo}</div> : <div className="glyph latin">{item.rr[0]}</div>}>
      {tabs}
      <p className="quiz-meta">Question {i + 1} of {round.length}. Score: {score}</p>
      {mode === 'j2r' ? (
        <form onSubmit={(e) => { e.preventDefault(); if (fb) next(); else submit(rrMatches(item, answer), answer); }}>
          <label className="field" htmlFor="jamo-answer"><span className="field-label">Type its sound in Latin letters</span></label>
          <input id="jamo-answer" autoFocus className="input center" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="for example: g, eo, ng" readOnly={!!fb} autoComplete="off" />
          <MotionButton className="btn primary" type="submit">{fb ? <>Next<ArrowRight /></> : 'Check'}</MotionButton>
        </form>
      ) : (
        <>
          <div className="options">
            {options.map((o) => <MotionButton key={o.jamo} lang="ko" className={`btn option ${fb && o.jamo === item.jamo ? 'right' : ''}`} disabled={!!fb} onClick={() => submit(o.jamo === item.jamo, o.jamo)}>{o.jamo}</MotionButton>)}
          </div>
          {fb && <MotionButton className="btn primary" autoFocus onClick={next}>Next<ArrowRight /></MotionButton>}
        </>
      )}
      <AnimatePresence>{fb && <RevealText key="fb" className={`feedback ${fb.ok ? 'ok' : 'bad'}`} role="status">{fb.ok ? <><CheckCircle />Correct</> : <><XCircle />Not quite. It is <span lang="ko">{item.jamo}</span> = {item.rr.join(' / ')}, as in <span lang="ko">{item.sound}</span>.</>}</RevealText>}</AnimatePresence>
    </Split>
  );
}

function Builder({ tabs }: TabProps) {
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
    <Split top side={
      <div className="detail">
        <div className="glyph" lang="ko">{syl}</div>
        <div className="fc-reading">{state.settings.showRomaji && <span>{romanize(syl)}</span>}<SpeakButton text={syl} /></div>
        <p className="muted" lang="ko">{l} + {v}{t ? ` + ${t}` : ''}</p>
        <PracticeButton text={syl} reading={syl} />
      </div>
    }>
        {tabs}
        <p className="muted small">Every syllable block is a <b>first consonant</b> + a <b>vowel</b> + an optional <b>final consonant</b> (<span lang="ko">받침</span>, batchim). A vowel is never written alone: the silent ㅇ takes the first spot, so 아 = ㅇ + ㅏ.</p>
        {pick(INITIALS, l, setL, 'First consonant')}
        {pick(VOWELS, v, setV, 'Vowel')}
        {pick(FINALS, t, setT, 'Final consonant (optional)')}
    </Split>
  );
}

function Write({ tabs, sel, onSelect }: TabProps & { sel: JamoEntry; onSelect: (e: JamoEntry) => void }) {
  const { logActivity } = useLang();
  const idx = JAMO.indexOf(sel);
  return (
    <Split top side={
      <div className="detail">
        <StrokeOrder text={sel.jamo} data={KO_STROKES} size={360} />
        <div className="fc-reading"><span>{sel.rr[0]}</span></div>
        <p className="muted small">Hangul is written from top to bottom and left to right. ㅇ is drawn counter-clockwise, starting at the top.</p>
      </div>
    }>
        {tabs}
        <div className="write-head">
          <MotionButton className="btn small" onClick={() => onSelect(JAMO[(idx - 1 + JAMO.length) % JAMO.length])}><CaretLeft />Previous</MotionButton>
          <MotionButton className="btn small" onClick={() => onSelect(JAMO[(idx + 1) % JAMO.length])}>Next<CaretRight /></MotionButton>
        </div>
        <DrawingCanvas char={sel.jamo} data={KO_STROKES} onComplete={() => logActivity({ reviews: 1 })} />
    </Split>
  );
}
