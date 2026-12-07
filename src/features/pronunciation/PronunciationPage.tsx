import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang, type PronTarget } from '../../lib/store';
import { Recorder, blobToBase64 } from '../../lib/recorder';
import { setupWhisper, transcribe, whisperStatus, type WhisperProgress, type WhisperStatus } from '../../lib/whisper';
import { scorePronunciation, type PronunciationResult } from '../../lib/scoring';
import { speak } from '../../lib/tts';
import { isTauri } from '../../lib/storage';
import { VoiceCheck } from '../../components/VoiceCheck';
import { JpText, NativeCredit, ProgressBar } from '../../components/common';

export function PronunciationPage() {
  const { state, params } = useApp();
  const { lang, logActivity } = useLang();
  const model = state.settings.whisperModel;
  const pool = useMemo<PronTarget[]>(() => [
    ...lang.pronunciationPool(),
    ...lang.vocabFor(state.settings.level).slice(0, 300).map((v) => ({ text: v.w, reading: v.r, meaning: v.m, alternatives: [v.w] })),
  ], [lang, state.settings.level]);
  // The target is the word picked with "Another word", else the one passed by navigation, else the first of the pool.
  // A new navigation target or a new pool (level/language change) discards the pick (state adjusted during render).
  const [picked, setPicked] = useState<PronTarget | null>(null);
  const [seen, setSeen] = useState({ nav: params.target, pool });
  if (seen.nav !== params.target || seen.pool !== pool) { setSeen({ nav: params.target, pool }); setPicked(null); }
  const target: PronTarget = picked ?? params.target ?? pool[0];

  const [status, setStatus] = useState<WhisperStatus | null>(null);
  const [progress, setProgress] = useState<WhisperProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<(PronunciationResult & { transcript: string }) | null>(null);
  const [myAudio, setMyAudio] = useState<string | null>(null);
  const rec = useRef<Recorder | null>(null);
  /** The word being recorded: "Another word" or navigation must not change what the take is scored against. */
  const recTarget = useRef<PronTarget | null>(null);
  const alive = useRef(true);
  const audioUrl = useRef<string | null>(null);
  useEffect(() => { audioUrl.current = myAudio; }, [myAudio]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      rec.current?.cancel(); // release the microphone if the user leaves mid-recording
      rec.current = null;
      if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    };
  }, []);

  const refresh = () => whisperStatus(model).then(setStatus).catch((e) => setError(String(e)));
  useEffect(() => { void refresh(); }, [model]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = !!status?.binary && !!status?.model;

  const install = async () => {
    setError(null);
    try { await setupWhisper(model, setProgress); await refresh(); }
    catch (e) { setError(`Download failed: ${e}`); }
    finally { setProgress(null); }
  };

  const toggleRecord = async () => {
    setError(null);
    if (!recording) {
      const r = new Recorder();
      try {
        await r.start();
        if (!alive.current) { r.cancel(); return; }
        rec.current = r;
        recTarget.current = target;
        setRecording(true); setResult(null);
      } catch (e) { r.cancel(); if (alive.current) setError(`Microphone not available: ${e}`); }
      return;
    }
    const scored = recTarget.current ?? target;
    const r = rec.current;
    rec.current = null;
    setRecording(false); setBusy(true);
    try {
      if (!r) throw new Error('not recording');
      const wav = await r.stop();
      if (!alive.current) return;
      const url = URL.createObjectURL(wav);
      setMyAudio((old) => { if (old) URL.revokeObjectURL(old); return url; });
      const text = await transcribe(await blobToBase64(wav), model, lang.whisperLanguage);
      if (!alive.current) return;
      const res = scorePronunciation({ normalize: lang.normalize, toUnits: lang.toUnits }, scored.reading, text, scored.alternatives ?? [scored.text]);
      setResult({ ...res, transcript: text });
      logActivity({ pron: 1 });
    } catch (e) {
      if (alive.current) setError(`Transcription failed: ${e}`);
    } finally { if (alive.current) setBusy(false); }
  };

  const random = () => { setPicked(pool[Math.floor(Math.random() * pool.length)]); setResult(null); };

  return (
    <section>
      <h1>Pronunciation practice</h1>
      <VoiceCheck />
      <div className="card center">
        <p className="muted">Say this:</p>
        <div lang={lang.id}><JpText w={target.text} r={target.reading} size="xl" /></div>
        {target.meaning && <p className="muted">{target.meaning}</p>}
        <NativeCredit k={target.text} />
        <div className="row center">
          <button className="btn" onClick={() => speak(target.reading, 1, target.text)}>▶ Reference audio</button>
          <button className="btn" onClick={() => speak(target.reading, 0.7, target.text)}>Slow</button>
          <button className="btn" onClick={random} disabled={recording || busy}>Another word</button>
        </div>
      </div>

      {!isTauri() ? (
        <div className="banner warn">Speech recognition runs in the desktop app (npm run tauri dev). In a plain browser you can still listen to the reference audio.</div>
      ) : !status ? <p className="muted">Checking speech engine…</p> : !status.supported ? (
        <div className="banner warn" role="status">Speech recognition is only available on Windows (x64).</div>
      ) : !ready ? (
        <div className="card">
          <h2>Set up offline speech recognition</h2>
          <p>Pronunciation checking uses <b>Whisper</b> running entirely on your computer — free, private, no internet needed after setup.
            The first time, the app downloads the whisper.cpp engine (~9 MB) and the <b>{model}</b> model ({model === 'base' ? '~148 MB' : '~488 MB'}) into:</p>
          <code className="path-code">{status.dir}</code>
          <p className="muted small">If it was installed before an app update, it needs a one-time re-download.</p>
          {progress ? (
            <>
              <p>Downloading {progress.stage === 'engine' ? 'engine' : 'model'}… {Math.round(progress.downloaded / 1e6)} / {Math.round(progress.total / 1e6) || '?'} MB</p>
              <ProgressBar value={progress.downloaded} max={progress.total || 1} label="Download progress" />
            </>
          ) : <button className="btn primary" onClick={install}>Download and set up</button>}
        </div>
      ) : (
        <div className="card center">
          <button className={`btn mic ${recording ? 'recording' : ''}`} onClick={toggleRecord} disabled={busy} aria-pressed={recording}>
            {busy ? 'Checking…' : recording ? '■ Stop' : '● Record'}
          </button>
          <p className="muted small">Press Record, say the word, press Stop.</p>
        </div>
      )}
      {error && <div className="banner error" role="alert">{error}</div>}

      {result && (
        <div className="card">
          <div className="row between">
            <h2>Score</h2>
            <span className={`score ${result.score >= 80 ? 'ok' : result.score >= 50 ? 'mid' : 'bad'}`}>{result.score}</span>
          </div>
          <p>Heard: <span className="jp" lang={lang.id}>{result.transcript || '(nothing)'}</span></p>
          <div className="diff" lang={lang.id} aria-label="Sound by sound comparison">
            {result.diff.map((d, i) => (
              <span key={i} className={`unit ${d.status}`} title={d.status === 'wrong' ? `You said ${d.heard}` : d.status}>
                {d.text}{d.status === 'wrong' && <small>{d.heard}</small>}
              </span>
            ))}
          </div>
          <p className="muted small"><span className="unit ok">ok</span> <span className="unit wrong">wrong</span> <span className="unit missing">missing</span> <span className="unit extra">extra</span></p>
          <div className="row">
            <button className="btn" onClick={() => speak(target.reading, 1, target.text)}>▶ Reference</button>
            {myAudio && <audio controls src={myAudio} aria-label="Your recording" />}
          </div>
        </div>
      )}
    </section>
  );
}
