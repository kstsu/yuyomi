import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp, useLang, type PronTarget } from '../../lib/store';
import { Recorder, blobToBase64 } from '../../lib/recorder';
import { setupWhisper, transcribe, whisperStatus, type WhisperProgress, type WhisperStatus } from '../../lib/whisper';
import { scorePronunciation, type PronunciationResult } from '../../lib/scoring';
import { isTauri } from '../../lib/env';
import { playSound } from '../../lib/sounds';
import { stopPlayback } from '../../lib/tts';
import { PRON_MISTAKE_BELOW } from '../../lib/notebook';

/** Scores at or above this get the "correct" sound and a green score. */
export const PRON_GOOD_FROM = 80;
/** Scores at or above this (and below PRON_GOOD_FROM) are shown as "close". */
export const PRON_CLOSE_FROM = 50;

/**
 * Where the offline speech check stands: web (a browser, no desktop features), checking, failed (its status could
 * not be read), unsupported (no speech engine for this processor), missing (not downloaded yet), ready.
 */
export type EngineState = 'web' | 'checking' | 'failed' | 'unsupported' | 'missing' | 'ready';

export function engineState(tauri: boolean, status: WhisperStatus | null, checkFailed = false): EngineState {
  if (!tauri) return 'web';
  if (!status) return checkFailed ? 'failed' : 'checking';
  if (!status.supported) return 'unsupported';
  return status.binary && status.model ? 'ready' : 'missing';
}

/** The score plus what Whisper wrote and the target it was scored against (`said`). */
export type PronCheckResult = PronunciationResult & { transcript: string; said: PronTarget };

/**
 * Everything the pronunciation check needs, shared by Pronunciation practice, Shadowing and Study now: the Whisper
 * status and download, recording, transcribing, scoring, and logging the attempt (study record, sounds, mistakes)
 * the same way everywhere. The take is always scored against the target that was shown when recording started.
 */
export function usePronunciationCheck({ onScored }: { onScored?: (r: PronCheckResult) => void } = {}) {
  const { state } = useApp();
  const { lang, logActivity, logMistake } = useLang();
  const model = state.settings.whisperModel;
  const [status, setStatus] = useState<WhisperStatus | null>(null);
  const [progress, setProgress] = useState<WhisperProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PronCheckResult | null>(null);
  const [myAudio, setMyAudio] = useState<string | null>(null);
  const rec = useRef<Recorder | null>(null);
  const recTarget = useRef<PronTarget | null>(null);
  const alive = useRef(true);
  const scoredCallback = useRef(onScored);
  useEffect(() => { scoredCallback.current = onScored; }, [onScored]);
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

  const refresh = useCallback(() => whisperStatus(model)
    .then((s) => { if (alive.current) { setStatus(s); setCheckFailed(false); } })
    .catch((e) => { if (alive.current) { setCheckFailed(true); setError(`The speech engine could not be checked: ${e}`); } }), [model]);
  useEffect(() => { void refresh(); }, [refresh]);
  /** Checks the speech engine again after a failed check. */
  const retryCheck = useCallback(() => { setError(null); setCheckFailed(false); void refresh(); }, [refresh]);

  const install = async () => {
    setError(null);
    try { await setupWhisper(model, (p) => { if (alive.current) setProgress(p); }); await refresh(); }
    catch (e) { if (alive.current) setError(`Download failed: ${e}`); }
    finally { if (alive.current) setProgress(null); }
  };

  const start = async (target: PronTarget) => {
    stopPlayback();
    const r = new Recorder();
    try {
      await r.start();
      if (!alive.current) { r.cancel(); return; }
      rec.current = r;
      recTarget.current = target;
      setRecording(true); setResult(null);
    } catch (e) { r.cancel(); if (alive.current) setError(`Microphone not available: ${e}`); }
  };

  const stop = async (fallback: PronTarget) => {
    const scored = recTarget.current ?? fallback;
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
      const heard = lang.readTranscript ? lang.readTranscript(text, scored) : text;
      const res = scorePronunciation({ normalize: lang.normalize, toUnits: lang.toUnits }, scored.reading, heard, scored.alternatives ?? [scored.text]);
      const full = { ...res, transcript: text, said: scored };
      setResult(full);
      scoredCallback.current?.(full);
      logActivity({ pron: 1 });
      if (res.score >= PRON_GOOD_FROM) playSound('correct');
      else if (res.score < PRON_MISTAKE_BELOW) {
        playSound('wrong');
        logMistake({ source: 'pronunciation', item: scored.text, reading: scored.reading, answer: scored.reading, given: text || undefined, note: `Score ${res.score} of 100` });
      }
    } catch (e) {
      if (alive.current) setError(`Transcription failed: ${e}`);
    } finally { if (alive.current) setBusy(false); }
  };

  /** Starts recording `target`, or stops the current take and scores it. */
  const toggleRecord = async (target: PronTarget) => {
    setError(null);
    if (recording) await stop(target);
    else await start(target);
  };

  const clearResult = useCallback(() => setResult(null), []);

  return {
    engine: engineState(isTauri(), status, checkFailed), status, model, progress, install, retryCheck,
    recording, busy, error, result, myAudio, toggleRecord, clearResult,
  };
}

export type PronCheck = ReturnType<typeof usePronunciationCheck>;
