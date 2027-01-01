import type { ReactNode } from 'react';
import { useLang, type PronTarget } from '../../lib/store';
import { speak } from '../../lib/tts';
import { ArrowClockwise, DownloadSimple, Info, Microphone, SpeakerHigh, Stop, WarningCircle } from '../../components/icons';
import { LineSkeleton, ProgressBar } from '../../components/common';
import { Blink, MotionButton } from '../../components/motion';
import { PRON_CLOSE_FROM, PRON_GOOD_FROM, type PronCheck, type PronCheckResult } from './usePronunciationCheck';

/** Plays a target at normal or slow speed (the reading is spoken, the written form finds native recordings). */
export const playTarget = (t: PronTarget, rate = 1) => speak(t.reading, rate, t.text);

/** The one-time download of the offline speech recognizer, with progress. */
export function WhisperSetup({ check }: { check: PronCheck }) {
  const { status, model, progress, install } = check;
  return (
    <div className="card">
      <h2>Set up offline speech recognition</h2>
      <p className="prose">Pronunciation checking uses <b>Whisper</b>, which runs entirely on your computer. It is free and private, and needs no internet after setup.
        The first time, the app downloads the whisper.cpp engine (~9 MB) and the <b>{model}</b> model ({model === 'base' ? '~148 MB' : '~488 MB'}) into:</p>
      {status && <code className="path-code">{status.dir}</code>}
      <p className="muted small">If it was installed before an app update, it needs a one-time re-download.</p>
      {progress ? (
        <>
          <p>Downloading the {progress.stage === 'engine' ? 'engine' : 'model'}: {Math.round(progress.downloaded / 1e6)} of {Math.round(progress.total / 1e6) || '?'} MB</p>
          <ProgressBar value={progress.downloaded} max={progress.total || 1} label="Download progress" />
        </>
      ) : <MotionButton className="btn primary" onClick={install}><DownloadSimple />Download and set up</MotionButton>}
    </div>
  );
}

/** The Record / Stop button with a one-line instruction. */
export function RecordPanel({ check, target, idleHint, recordingHint }: { check: PronCheck; target: PronTarget; idleHint: string; recordingHint: string }) {
  const { recording, busy, toggleRecord } = check;
  return (
    <div className="card record-panel">
      <MotionButton className={`btn mic ${recording ? 'recording' : 'primary'}`} onClick={() => void toggleRecord(target)} disabled={busy} aria-pressed={recording}>
        {busy ? 'Checking…' : recording ? <><Blink><Stop /></Blink>Stop</> : <><Microphone />Record</>}
      </MotionButton>
      <p className="muted small" aria-live="polite">{recording ? recordingHint : idleHint}</p>
    </div>
  );
}

/**
 * Everything below the target on a speaking page, by engine state: a browser note, a loading line, an
 * "unsupported" note, the download card, or the record panel. Errors and the result follow.
 */
export function PronCheckPanel({ check, target, idleHint, recordingHint, resultActions }: {
  check: PronCheck; target: PronTarget; idleHint: string; recordingHint: string; resultActions?: ReactNode;
}) {
  const { engine } = check;
  return (
    <>
      {engine === 'web' ? (
        <div className="banner warn"><Info /><span className="banner-body">Checking your pronunciation works in the desktop app. In a web browser you can still listen to the example.</span></div>
      ) : engine === 'checking' ? <div className="card"><LineSkeleton label="Checking the speech engine" /></div>
        : engine === 'failed' ? (
          <div className="banner error" role="alert">
            <WarningCircle /><span className="banner-body">{check.error ?? 'The speech engine could not be checked.'}</span>
            <MotionButton className="btn small" onClick={check.retryCheck}><ArrowClockwise />Try again</MotionButton>
          </div>
        ) : engine === 'unsupported' ? (
          <div className="banner warn" role="status"><Info /><span className="banner-body">Checking your pronunciation is not available for this computer&apos;s processor yet.</span></div>
        ) : engine === 'missing' ? <WhisperSetup check={check} />
          : engine === 'ready' ? <RecordPanel check={check} target={target} idleHint={idleHint} recordingHint={recordingHint} /> : null}
      {engine !== 'failed' && <PronError error={check.error} />}
      {check.result && <PronResult result={check.result} myAudio={check.myAudio} actions={resultActions} />}
    </>
  );
}

export function PronError({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="banner error" role="alert"><WarningCircle /><span className="banner-body">{error}</span></div>;
}

const scoreClass = (score: number) => (score >= PRON_GOOD_FROM ? 'ok' : score >= PRON_CLOSE_FROM ? 'mid' : 'bad');

/** The score, what Whisper heard, and the sound-by-sound comparison (morae for Japanese, letters for Korean). */
export function PronResult({ result, myAudio, actions }: { result: PronCheckResult; myAudio: string | null; actions?: ReactNode }) {
  const { lang } = useLang();
  return (
    <div className="card">
      <div className="score-head">
        <h2>Your score</h2>
        <span className={`score ${scoreClass(result.score)}`}>{result.score}<span className="muted small"> / 100</span></span>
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
        <MotionButton className="btn" onClick={() => playTarget(result.said)}><SpeakerHigh />Listen again</MotionButton>
        {myAudio && <audio controls src={myAudio} aria-label="Your recording" />}
        {actions}
      </div>
    </div>
  );
}
