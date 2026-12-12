import { useCallback, useEffect, useState } from 'react';
import { useLang } from '../lib/store';
import { setupEngine, type TtsProgress } from '../lib/audio';
import { probeAudio, voiceNotice, type AudioProbe } from '../lib/audioProbe';
import { DownloadSimple, Info, WarningCircle } from './icons';
import { ProgressBar } from './common';
import { MotionButton } from './motion';

const mb = (n: number) => `${Math.round(n / 1e6)} MB`;

/** Download button + progress for the offline voice engine (shared by Settings and the banner). */
export function EngineSetup({ onDone }: { onDone?: () => void }) {
  const [p, setP] = useState<TtsProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setErr(null);
    try { await setupEngine(setP); onDone?.(); } catch (e) { setErr(`Download failed: ${e}`); } finally { setBusy(false); setP(null); }
  };
  return (
    <div>
      {busy ? (
        <>
          <p>Downloading the {p?.stage === 'model' ? 'voice model' : 'voice engine'}… {p ? `${mb(p.downloaded)} of ${p.total ? mb(p.total) : '?'}` : ''}</p>
          <ProgressBar value={p?.downloaded ?? 0} max={p?.total || 1} label="Voice download progress" />
          {p && p.total > 0 && p.downloaded >= p.total && <p className="muted small">Unpacking…</p>}
        </>
      ) : <MotionButton className="btn primary" onClick={go}><DownloadSimple />Download the voice (161 MB)</MotionButton>}
      {err && <p className="field-error" role="alert"><WarningCircle />{err}</p>}
    </div>
  );
}

/**
 * What can speak in the active language (see lib/audioProbe.ts); null while checking. `recheck` runs the check
 * again, e.g. after the offline voice was downloaded.
 */
export function useAudioProbe(): { probe: AudioProbe | null; recheck: () => void } {
  const { lang } = useLang();
  const [probe, setProbe] = useState<AudioProbe | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void probeAudio(lang.ttsLocale).then((p) => { if (!cancelled) setProbe(p); });
    return () => { cancelled = true; };
  }, [lang.ttsLocale, attempt]);
  const recheck = useCallback(() => setAttempt((n) => n + 1), []);
  return { probe, recheck };
}

/** Shown on audio pages when no good audio source is available yet. */
export function VoiceCheck() {
  const { lang } = useLang();
  const { probe, recheck } = useAudioProbe();
  const notice = probe ? voiceNotice(probe) : 'ok';
  if (notice === 'ok') return null;
  if (notice === 'needVoice') return <div className="banner warn" role="alert"><WarningCircle /><span className="banner-body">{lang.voiceHelp}</span></div>;
  return (
    <div className="banner warn" role="status">
      <Info />
      <div className="banner-body">
        <p><b>Get the offline voice.</b> It is free, speaks Japanese and Korean, and works without internet. Words that have a native speaker recording still play that recording.
        If you installed it before an app update, download it once more.</p>
      </div>
      <EngineSetup onDone={recheck} />
    </div>
  );
}
