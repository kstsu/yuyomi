import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { VoiceCheck } from '../../components/VoiceCheck';
import { ArrowRight, Headphones } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton } from '../../components/motion';
import { playSound } from '../../lib/sounds';
import { answerOptions, listeningMistake, listeningPool, type ListenMode } from './quiz';
import { ChoiceOptions, ListenFeedback, PlayButtons, playItem } from './ListenParts';

/** State updater that picks a new random position (called by React, not during render). */
const randomPick = () => Math.random();

export function ListeningPage() {
  const { state } = useApp();
  const { lang, logActivity, logMistake } = useLang();
  const [mode, setMode] = useState<ListenMode>('meaning');
  /** Random position in [0, 1) that selects the current item; changed only by user actions, never during render. */
  const [pick, setPick] = useState(Math.random);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<{ ok: boolean } | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0 });

  const pool = useMemo(() => listeningPool(lang, state.settings.level, mode), [lang, mode, state.settings.level]);

  // Browsers (and Tauri's webview) may block audio before the first interaction, and a page that starts
  // talking on its own is unwelcome: only auto-play after the user has acted on this page.
  const interacted = useRef(false);
  const touch = () => { interacted.current = true; };

  const item = pool[Math.min(pool.length - 1, Math.floor(pick * pool.length))];
  const options = useMemo(() => (item ? answerOptions(item, pool) : []), [item, pool]);

  const grade = (ok: boolean, given: string) => {
    touch();
    playSound(ok ? 'correct' : 'wrong');
    if (!ok && item) logMistake(listeningMistake(item, mode, given));
    setResult({ ok });
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    logActivity({ reviews: 1 });
  };
  const next = () => { touch(); setResult(null); setInput(''); setPick(randomPick); };
  // Auto-play each new item, but not the very first one on page load.
  useEffect(() => { if (item && interacted.current) playItem(item); }, [item]);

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
        {([['meaning', 'Pick the meaning'], ['type', 'Type what you hear'], ['sentence', 'Sentences']] as [ListenMode, string][]).map(([m, l]) => (
          <MotionButton key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'tab active' : 'tab'} onClick={() => { touch(); setMode(m); setPick(randomPick); setResult(null); setInput(''); }}>{l}</MotionButton>
        ))}
      </div>
      <div className="card quiz">
        <p className="quiz-meta">Score: {score.right} of {score.total}</p>
        <PlayButtons item={item} onPlay={touch} autoFocus />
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
        ) : <ChoiceOptions options={options} answer={item.answer} answered={!!result} onPick={(o) => grade(o === item.answer, o)} />}
        <AnimatePresence>
        {result && (
          <ListenFeedback key="result" item={item} ok={result.ok}>
            {mode !== 'type' && <MotionButton className="btn primary" onClick={next}>Next<ArrowRight /></MotionButton>}
          </ListenFeedback>
        )}
        </AnimatePresence>
      </div>
    </section>
  );
}
