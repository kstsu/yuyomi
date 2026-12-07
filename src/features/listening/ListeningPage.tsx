import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { speak } from '../../lib/tts';
import { VoiceCheck } from '../../components/VoiceCheck';
import { JpText } from '../../components/common';

type Mode = 'meaning' | 'type' | 'sentence';
interface Item { audio: string; display: string; reading: string; answer: string }
// audio = text to synthesize (kana reading where it helps); display = written form, also the native-recording key.

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function ListeningPage() {
  const { state } = useApp();
  const { lang, logActivity } = useLang();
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

  const grade = (ok: boolean) => {
    touch();
    setResult({ ok });
    setScore((s) => ({ right: s.right + (ok ? 1 : 0), total: s.total + 1 }));
    logActivity({ reviews: 1 });
  };
  const next = () => { touch(); setResult(null); setInput(''); setPick(Math.random()); };
  // Auto-play each new item, but not the very first one on page load.
  useEffect(() => { if (item && interacted.current) speak(item.audio, 1, item.display); }, [item]);

  if (!item) return <section><h1>Listening</h1><p>No items for this level yet.</p></section>;

  return (
    <section>
      <h1>Listening</h1>
      <VoiceCheck />
      <div className="tabs" role="group" aria-label="Exercise type">
        {([['meaning', 'Word → meaning'], ['type', 'Type what you hear'], ['sentence', 'Sentences']] as [Mode, string][]).map(([m, l]) => (
          <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? 'tab active' : 'tab'} onClick={() => { touch(); setMode(m); setPick(Math.random()); setResult(null); setInput(''); }}>{l}</button>
        ))}
      </div>
      <div className="card quiz">
        <p className="muted">Score {score.right}/{score.total}</p>
        <button className="btn primary big-play" onClick={() => { touch(); speak(item.audio, 1, item.display); }} autoFocus aria-label="Play audio">▶ Play</button>
        <button className="btn small" onClick={() => { touch(); speak(item.audio, 0.7, item.display); }}>Slow</button>
        {mode === 'type' ? (
          <form onSubmit={(e) => {
            e.preventDefault();
            if (result) { next(); return; }
            const typed = lang.normalize(lang.toNativeInput(input));
            grade(typed === lang.normalize(item.reading));
          }}>
            <input className="input center" lang={lang.id} value={input} onChange={(e) => setInput(e.target.value)} readOnly={!!result}
              placeholder={lang.id === 'ja' ? 'Type in hiragana or romaji' : `Type in ${lang.scripts[0]} (needs the ${lang.name} keyboard)`} aria-label="What you heard" />
            {input && !result && <div className="muted jp">{lang.toNativeInput(input)}</div>}
            <button className="btn primary" type="submit">{result ? 'Next' : 'Check'}</button>
          </form>
        ) : (
          <div className="options vertical">
            {options.map((o) => (
              <button key={o} className={`btn option ${result && o === item.answer ? 'right' : ''}`} disabled={!!result} onClick={() => grade(o === item.answer)}>{o}</button>
            ))}
          </div>
        )}
        {result && (
          <div className="reveal" role="status">
            <p className={result.ok ? 'ok' : 'bad'}>{result.ok ? 'Correct!' : 'Not quite.'}</p>
            <p lang={lang.id}><JpText w={item.display} r={item.reading} size="lg" /></p>
            <p className="muted">{item.answer}</p>
            {mode !== 'type' && <button className="btn primary" onClick={next}>Next</button>}
          </div>
        )}
      </div>
    </section>
  );
}
