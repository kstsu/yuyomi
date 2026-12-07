import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang, type PronTarget } from '../../lib/store';
import { Recorder, blobToBase64 } from '../../lib/recorder';
import { setupWhisper, transcribe, whisperStatus, type WhisperProgress, type WhisperStatus } from '../../lib/whisper';
import { scorePronunciation, type PronunciationResult } from '../../lib/scoring';
import { speak } from '../../lib/tts';
import { isTauri } from '../../lib/storage';
import { VoiceCheck } from '../../components/VoiceCheck';
import { ArrowsClockwise, DownloadSimple, Microphone, SpeakerHigh, Stop, WarningCircle, Info } from '../../components/icons';
import { JpText, LineSkeleton, NativeCredit, PageHeader, ProgressBar } from '../../components/common';
import { Blink, MotionButton } from '../../components/motion';
import { playSound } from '../../lib/sounds';
import { PRON_MISTAKE_BELOW } from '../../lib/notebook';

export function PronunciationPage() {
  const { state, params } = useApp();
  const { lang, logActivity, logMistake } = useLang();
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
      if (res.score >= 80) playSound('correct');
      else if (res.score < PRON_MISTAKE_BELOW) {
        playSound('wrong');
        logMistake({ source: 'pronunciation', item: scored.text, reading: scored.reading, answer: scored.reading, given: text || undefined, note: `Score ${res.score} of 100` });
      }
    } catch (e) {
      if (alive.current) setError(`Transcription failed: ${e}`);
    } finally { if (alive.current) setBusy(false); }
  };

  const random = () => { setPicked(pool[Math.floor(Math.random() * pool.length)]); setResult(null); };

  return (
    <section>
      <PageHeader title="Pronunciation practice" sub="Listen to a native speaker, record yourself, and see which sounds matched." />
      <VoiceCheck />
      <div className="card raised pron-target">
        <p className="say">Say this</p>
        <div lang={lang.id}><JpText w={target.text} r={target.reading} size="xl" /></div>
        {target.meaning && <p className="muted">{target.meaning}</p>}
        <NativeCredit k={target.text} />
        <div className="row">
          <MotionButton className="btn" onClick={() => speak(target.reading, 1, target.text)}><SpeakerHigh />Listen</MotionButton>
          <MotionButton className="btn" onClick={() => speak(target.reading, 0.7, target.text)}>Listen slowly</MotionButton>
          <MotionButton className="btn ghost" onClick={random} disabled={recording || busy}><ArrowsClockwise />Another word</MotionButton>
        </div>
      </div>

      {!isTauri() ? (
        <div className="banner warn"><Info /><span className="banner-body">Checking your pronunciation works in the desktop app. In a web browser you can still listen to the example.</span></div>
      ) : !status ? <div className="card"><LineSkeleton label="Checking the speech engine" /></div> : !status.supported ? (
        <div className="banner warn" role="status"><Info /><span className="banner-body">Checking your pronunciation is only available on Windows (x64).</span></div>
      ) : !ready ? (
        <div className="card">
          <h2>Set up offline speech recognition</h2>
          <p className="prose">Pronunciation checking uses <b>Whisper</b>, which runs entirely on your computer. It is free and private, and needs no internet after setup.
            The first time, the app downloads the whisper.cpp engine (~9 MB) and the <b>{model}</b> model ({model === 'base' ? '~148 MB' : '~488 MB'}) into:</p>
          <code className="path-code">{status.dir}</code>
          <p className="muted small">If it was installed before an app update, it needs a one-time re-download.</p>
          {progress ? (
            <>
              <p>Downloading the {progress.stage === 'engine' ? 'engine' : 'model'}: {Math.round(progress.downloaded / 1e6)} of {Math.round(progress.total / 1e6) || '?'} MB</p>
              <ProgressBar value={progress.downloaded} max={progress.total || 1} label="Download progress" />
            </>
          ) : <MotionButton className="btn primary" onClick={install}><DownloadSimple />Download and set up</MotionButton>}
        </div>
      ) : (
        <div className="card record-panel">
          <MotionButton className={`btn mic ${recording ? 'recording' : 'primary'}`} onClick={toggleRecord} disabled={busy} aria-pressed={recording}>
            {busy ? 'Checking…' : recording ? <><Blink><Stop /></Blink>Stop</> : <><Microphone />Record</>}
          </MotionButton>
          <p className="muted small">{recording ? 'Recording. Say the word, then press Stop.' : 'Press Record, say the word, then press Stop.'}</p>
        </div>
      )}
      {error && <div className="banner error" role="alert"><WarningCircle /><span className="banner-body">{error}</span></div>}

      {result && (
        <div className="card">
          <div className="score-head">
            <h2>Your score</h2>
            <span className={`score ${result.score >= 80 ? 'ok' : result.score >= 50 ? 'mid' : 'bad'}`}>{result.score}<span className="muted small"> / 100</span></span>
          </div>
          <p>What the app heard: <span className="jp" lang={lang.id}>{result.transcript || '(nothing)'}</span></p>
          <div className="diff" lang={lang.id} aria-label="Sound by sound comparison">
            {result.diff.map((d, i) => (
              <span key={i} className={`unit ${d.status}`} title={d.status === 'wrong' ? `You said ${d.heard}` : d.status}>
                {d.text}{d.status === 'wrong' && <small>{d.heard}</small>}
              </span>
            ))}
          </div>
          <p className="unit-legend">Key: <span className="unit ok">matched</span> <span className="unit wrong">different</span> <span className="unit missing">missing</span> <span className="unit extra">extra</span></p>
          <div className="row">
            <MotionButton className="btn" onClick={() => speak(target.reading, 1, target.text)}><SpeakerHigh />Listen again</MotionButton>
            {myAudio && <audio controls src={myAudio} aria-label="Your recording" />}
          </div>
        </div>
      )}
    </section>
  );
}
