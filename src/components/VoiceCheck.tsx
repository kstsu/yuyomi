import { useEffect, useState } from 'react';
import { useLang } from '../lib/store';
import { waitForVoice } from '../lib/tts';
import { isTauri } from '../lib/storage';
import { setupEngine, ttsStatus, type TtsProgress } from '../lib/audio';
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

/** Shown on audio pages when no good audio source is available yet. */
export function VoiceCheck() {
  const { lang } = useLang();
  const [state, setState] = useState<'ok' | 'needEngine' | 'needVoice'>('ok');
  const systemVoice = () => waitForVoice(lang.ttsLocale).then((v) => setState(v ? 'ok' : 'needVoice'));
  const check = () => {
    if (!isTauri()) { void systemVoice(); return; }
    ttsStatus().then((s) => { if (s && !s.supported) void systemVoice(); else setState(s?.installed ? 'ok' : 'needEngine'); }).catch(() => setState('needEngine'));
  };
  useEffect(check, [lang.ttsLocale]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'ok') return null;
  if (state === 'needVoice') return <div className="banner warn" role="alert"><WarningCircle /><span className="banner-body">{lang.voiceHelp}</span></div>;
  return (
    <div className="banner warn" role="status">
      <Info />
      <div className="banner-body">
        <p><b>Get the offline voice.</b> It is free, speaks Japanese and Korean, and works without internet. Words that have a native speaker recording still play that recording.
        If you installed it before an app update, download it once more.</p>
      </div>
      <EngineSetup onDone={check} />
    </div>
  );
}
