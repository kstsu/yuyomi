import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { speak } from '../../lib/tts';
import { VoiceCheck } from '../../components/VoiceCheck';
import { ArrowRight, CheckCircle, Headphones, Play, XCircle } from '../../components/icons';
import { EmptyState, JpText, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';
import { playSound } from '../../lib/sounds';

type Mode = 'meaning' | 'type' | 'sentence';
interface Item { audio: string; display: string; reading: string; answer: string }
// audio = text to synthesize (kana reading where it helps); display = written form, also the native-recording key.

/** State updater that picks a new random position (called by React, not during render). */
const randomPick = () => Math.random();

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function ListeningPage() {
  const { state } = useApp();
  const { lang, logActivity, logMistake } = useLang();
  const [mode, setMode] = useState<Mode>('meaning');
  /** Random position in [0, 1) that selects the current item; changed only by user actions, never during render. */
  const [pick, setPick] = useState(Math.random);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<{ ok: boolean } | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const pool: Item[] = useMemo(() => {
    if (mode === 'sentence') {
      const s = [
        ...lang.vocab.filter((v) => v.ex).map((v) => ({ audio: lang.id === 'ja' ? v.ex!.r : v.ex!.s, display: v.ex!.s, reading: v.ex!.r, answer: v.ex!.en })),
        ...lang.grammar.flatMap((g) => g.examples.map((e) => ({ audio: e.ja, display: e.ja, reading: e.ja, answer: e.en }))),
      ];
      return s;
    }
    // Short words make "type what you hear" fair for beginners.
    const words = lang.vocabFor(state.settings.level).filter((v) => mode === 'meaning' || [...v.r].length <= 5);
    return words.map((v) => ({ audio: v.r, display: v.w, reading: v.r, answer: v.m }));
  }, [lang, mode, state.settings.level]);

  // Browsers (and Tauri's webview) may block audio before the first interaction, and a page that starts
  // talking on its own is unwelcome: only auto-play after the user has acted on this page.
  const interacted = useRef(false);
  const touch = () => { interacted.current = true; };

  const item = pool[Math.min(pool.length - 1, Math.floor(pick * pool.length))];
  const options = useMemo(() => {
    if (!item) return [];
    // Distinct answers only: two words can share a meaning, which would give duplicate keys and two "right" buttons.
    const others = [...new Set(pool.map((p) => p.answer))].filter((a) => a !== item.answer);
    return shuffle([item.answer, ...shuffle(others).slice(0, 3)]);
  }, [item, pool]);

  const grade = (ok: boolean, given: string) => {
    touch();
    playSound(ok ? 'correct' : 'wrong');
    if (!ok && item) {
      logMistake({
        source: 'listening', item: item.display, reading: item.reading,
        answer: mode === 'type' ? item.reading : item.answer, given: given.trim() || undefined,
        note: mode === 'type' ? 'Type what you hear' : mode === 'sentence' ? `Sentence: ${item.answer}` : 'Pick the meaning',
      });
    }
    setResult({ ok });
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    logActivity({ reviews: 1 });
  };
  const next = () => { touch(); setResult(null); setInput(''); setPick(randomPick); };
  // Auto-play each new item, but not the very first one on page load.
  useEffect(() => { if (item && interacted.current) speak(item.audio, 1, item.display); }, [item]);

  if (!item) return (
    <section>
      <PageHeader title="Listening" />
      <div className="card"><EmptyState icon={<Headphones />} title="Nothing to listen to yet">There are no words of this kind at your level. Try the Sentences exercise, or pick another level in Settings.</EmptyState></div>
    </section>
  );

  return (
    <section>
      <PageHeader title="Listening" sub="Train your ear. Play the audio as often as you like, then answer." />
      <VoiceCheck />
      <div className="tabs" role="group" aria-label="Exercise type">
        {([['meaning', 'Pick the meaning'], ['type', 'Type what you hear'], ['sentence', 'Sentences']] as [Mode, string][]).map(([m, l]) => (
          <MotionButton key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'tab active' : 'tab'} onClick={() => { touch(); setMode(m); setPick(randomPick); setResult(null); setInput(''); }}>{l}</MotionButton>
        ))}
      </div>
      <div className="card quiz">
        <p className="quiz-meta">Score: {score.right} of {score.total}</p>
        <div className="play-row">
          <MotionButton className="btn primary large" onClick={() => { touch(); speak(item.audio, 1, item.display); }} autoFocus aria-label="Play audio"><Play />Play</MotionButton>
          <MotionButton className="btn large" onClick={() => { touch(); speak(item.audio, 0.7, item.display); }}>Play slowly</MotionButton>
        </div>
        {mode === 'type' ? (
          <form onSubmit={(e) => {
            e.preventDefault();
            if (result) { next(); return; }
            const typed = lang.normalize(lang.toNativeInput(input));
            grade(typed === lang.normalize(item.reading), lang.toNativeInput(input));
          }}>
            <label className="field" htmlFor="heard"><span className="field-label">What did you hear?</span></label>
            <input id="heard" className="input center" lang={lang.id} value={input} onChange={(e) => setInput(e.target.value)} readOnly={!!result} autoComplete="off"
              placeholder={lang.id === 'ja' ? 'Hiragana or romaji' : `In ${lang.scripts[0]}`} aria-describedby="heard-help" />
            <span id="heard-help" className="field-help">{lang.id === 'ja' ? 'Romaji turns into hiragana as you type.' : `Needs the ${lang.name} keyboard. See Help for how to add it.`}</span>
            {input && !result && <div className="muted jp">{lang.toNativeInput(input)}</div>}
            <MotionButton className="btn primary" type="submit">{result ? <>Next<ArrowRight /></> : 'Check'}</MotionButton>
          </form>
        ) : (
          <div className="options vertical">
            {options.map((o) => (
              <MotionButton key={o} className={`btn option ${result && o === item.answer ? 'right' : ''}`} disabled={!!result} onClick={() => grade(o === item.answer, o)}>{o}</MotionButton>
            ))}
          </div>
        )}
        <AnimatePresence>
        {result && (
          <Reveal key="result" role="status">
            <p className={`feedback ${result.ok ? 'ok' : 'bad'}`}>{result.ok ? <><CheckCircle />Correct</> : <><XCircle />Not quite. Here is the answer:</>}</p>
            <p lang={lang.id}><JpText w={item.display} r={item.reading} size="lg" /></p>
            <p className="muted">{item.answer}</p>
            {mode !== 'type' && <MotionButton className="btn primary" onClick={next}>Next<ArrowRight /></MotionButton>}
          </Reveal>
        )}
        </AnimatePresence>
      </div>
    </section>
  );
}
