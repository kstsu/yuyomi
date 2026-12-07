import { useEffect, useState } from 'react';
import { useLang } from '../lib/store';
import { waitForVoice } from '../lib/tts';
import { isTauri } from '../lib/storage';
import { setupEngine, ttsStatus, type TtsProgress } from '../lib/audio';
import { ProgressBar } from './common';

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
          <p>Downloading {p?.stage === 'model' ? 'voice model' : 'voice engine'}… {p ? `${mb(p.downloaded)} / ${p.total ? mb(p.total) : '?'}` : ''}</p>
          <ProgressBar value={p?.downloaded ?? 0} max={p?.total || 1} label="Voice download progress" />
          {p && p.total > 0 && p.downloaded >= p.total && <p className="muted small">Unpacking…</p>}
        </>
      ) : <button className="btn primary" onClick={go}>Download offline voice (~161 MB)</button>}
      {err && <p className="bad" role="alert">{err}</p>}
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
  if (state === 'needVoice') return <div className="banner warn" role="alert">{lang.voiceHelp}</div>;
  return (
    <div className="banner warn" role="status">
      <div>
        <b>Get offline audio.</b> Download the free offline voice (Japanese and Korean, works without internet; saved in the app data folder).
        Words with a native-speaker recording play that recording instead.
        If you had it installed before an app update, it needs a one-time re-download.
      </div>
      <EngineSetup onDone={check} />
    </div>
  );
}
