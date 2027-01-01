import { useEffect, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { clearNativeCache, deleteEngine, play, PlayCancelled, ttsStatus, type TtsStatus } from '../../lib/audio';
import { isTauri } from '../../lib/env';
import { downloadRecordings, type PackProgress } from '../../lib/recordingPack';
import { EngineSetup } from '../../components/VoiceCheck';
import { DownloadSimple, Play, Trash, WarningCircle, ArrowClockwise } from '../../components/icons';
import { LineSkeleton, ProgressBar } from '../../components/common';
import type { NativeRecording, Settings } from '../../lib/types';
import { MotionButton } from '../../components/motion';
import { Select } from '../../components/Select';
import { useNativeAudio } from '../../languages/useNativeAudio';

const mb = (n: number) => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface PackState extends PackProgress { cancelled: boolean; running: boolean }

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Inline two-step confirmation (replaces window.confirm): the destructive action needs a second, explicit click. */
function ConfirmButton({ label, question, confirmLabel, onConfirm, disabled }: {
  label: string; question: string; confirmLabel: string; onConfirm: () => Promise<void> | void; disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking) return <MotionButton type="button" className="btn small" onClick={() => setAsking(true)} disabled={disabled}><Trash />{label}</MotionButton>;
  return (
    <span className="row" role="group" aria-label={question}>
      <span>{question}</span>
      <MotionButton type="button" className="btn small danger" autoFocus disabled={busy}
        onClick={async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setAsking(false); } }}>{confirmLabel}</MotionButton>
      <MotionButton type="button" className="btn small" disabled={busy} onClick={() => setAsking(false)}>Cancel</MotionButton>
    </span>
  );
}

export function AudioSettings() {
  const { state, update } = useApp();
  const { lang } = useLang();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const [status, setStatus] = useState<TtsStatus | null>(null);
  const [pack, setPack] = useState<PackState | null>(null);
  const [msg, setMsg] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const alive = useRef(true);
  const abort = useRef<AbortController | null>(null);
  const running = useRef(false); // synchronous guard: state updates are too slow to stop a double click

  const refresh = () => { void ttsStatus().then((v) => { if (alive.current) setStatus(v); }).catch(() => { if (alive.current) setStatus(null); }); };
  useEffect(() => {
    alive.current = true;
    refresh();
    return () => { alive.current = false; abort.current?.abort(); };
  }, []);

  const native = useNativeAudio(lang.id);
  const recs = Object.values(native).flat();
  const packBytes = recs.reduce((n, r) => n + (r.b ?? 150_000), 0);
  const voice = s.voices[lang.id] ?? 0;

  const downloadPack = async (list: NativeRecording[]) => {
    if (running.current || !list.length) return;
    running.current = true;
    const ctl = new AbortController();
    abort.current = ctl;
    let last: PackProgress = { done: 0, total: list.length, errors: [], resumesAt: null };
    try {
      await downloadRecordings(list, ctl.signal, (p) => { last = p; if (alive.current) setPack({ ...p, cancelled: false, running: true }); });
    } finally {
      running.current = false;
      abort.current = null;
      if (alive.current) setPack({ ...last, running: false, cancelled: ctl.signal.aborted });
      if (alive.current) refresh();
    }
  };

  const preview = () => {
    setMsg(null);
    play({ text: lang.pronunciationPool()[0]?.reading ?? '', lang: lang.id, locale: lang.ttsLocale }, { settings: { ...s, audioSource: 'engine' }, native: () => Promise.resolve({}) })
      .catch((e) => { if (!(e instanceof PlayCancelled) && alive.current) setMsg({ kind: 'error', text: `Could not play the preview: ${errText(e)}` }); });
  };

  return (
    <div className="section form">
      <h2>Audio</h2>
      <p className="section-desc">Where the app gets its voices. With Best available, a native speaker recording plays first, then the offline voice, then a voice from your system if it has one for this language.</p>
      <div className="radio-cards">
        {([['auto', 'Best available', 'Native recordings first, then the offline voice'], ['engine', 'Offline voice only', 'One consistent voice, no recordings'], ['system', 'System voices', 'Needs a voice for the language on your computer']] as [Settings['audioSource'], string, string][]).map(([id, l, d]) => (
          <label key={id} className={`radio-card ${s.audioSource === id ? 'sel' : ''}`}>
            <input type="radio" name="audio-src" checked={s.audioSource === id} onChange={() => set({ audioSource: id })} />
            <b>{l}</b><small>{d}</small>
          </label>
        ))}
      </div>

      <h3>Offline voice (Supertonic 3, for Japanese and Korean)</h3>
      {!isTauri() ? <p className="muted">Available in the desktop app.</p> : !status ? <LineSkeleton label="Checking the offline voice" /> : !status.supported ? (
        <p className="muted">Not available for this computer&apos;s processor yet.</p>
      ) : status.installed ? (
        <>
          <p>Installed ({mb(status.engine_bytes)}). Saved audio uses {mb(status.cache_bytes)}.</p>
          <div className="fields">
            <div className="field"><span className="field-label" id="voice-label">{lang.name} voice</span>
              <Select value={voice} onChange={(v) => set({ voices: { ...s.voices, [lang.id]: v } })} aria-labelledby="voice-label"
                options={Array.from({ length: 10 }, (_, i) => ({ value: i, label: `Voice ${i + 1}` }))} />
            </div>
          </div>
          <div className="row">
            <MotionButton className="btn small" onClick={preview}><Play />Preview voice</MotionButton>
            <ConfirmButton label="Delete offline voice" question="Delete the offline voice and its cache?" confirmLabel="Yes, delete"
              onConfirm={async () => {
                try { await deleteEngine(); } catch (e) { setMsg({ kind: 'error', text: `Could not delete the offline voice: ${errText(e)}` }); }
                refresh();
              }} />
          </div>
        </>
      ) : (
        <>
          <p className="muted small">Not installed. If it was installed before an app update, it needs a one-time re-download.</p>
          <EngineSetup onDone={refresh} />
        </>
      )}
      {msg && (msg.kind === 'error'
        ? <p className="field-error" role="alert"><WarningCircle />{msg.text}</p>
        : <p className="muted" role="status">{msg.text}</p>)}

      <h3>Native-speaker recordings ({lang.name})</h3>
      <p className="prose">{Object.keys(native).length} words and sentences have a recording ({recs.length} files, about {mb(packBytes)}). Each one downloads the first time you play it. Download them all to use them offline.</p>
      {isTauri() && (
        <>
          {status && <p className="muted small">Cached on disk: {mb(status.native_bytes)}</p>}
          {pack?.running ? (
            <>
              <p>Downloading {pack.done} of {pack.total}…{pack.errors.length > 0 && ` (${pack.errors.length} failed so far)`}</p>
              <ProgressBar value={pack.done} max={pack.total} label="Audio pack progress" />
              {pack.resumesAt !== null && <p className="muted small" role="status">Wikimedia limits how fast recordings can be downloaded. The download continues by itself at {clock(pack.resumesAt)}. Keep this page open.</p>}
              <MotionButton type="button" className="btn small" onClick={() => abort.current?.abort()}>Cancel download</MotionButton>
            </>
          ) : (
            <div className="row">
              <MotionButton className="btn small" onClick={() => void downloadPack(recs)} disabled={!recs.length}><DownloadSimple />Download all recordings</MotionButton>
              <ConfirmButton label="Delete cached recordings" question="Delete all cached recordings?" confirmLabel="Yes, delete"
                onConfirm={async () => {
                  try { await clearNativeCache(); } catch (e) { setMsg({ kind: 'error', text: `Could not delete the cache: ${errText(e)}` }); }
                  refresh();
                }} />
              {pack && <span className="muted small" role="status">{pack.cancelled ? `Cancelled after ${pack.done} of ${pack.total}.` : `Done${pack.errors.length ? `, ${pack.errors.length} failed` : ''}.`}</span>}
            </div>
          )}
          {pack && !pack.running && pack.errors.length > 0 && (
            <div role="alert">
              <p className="bad">{pack.errors.length} file{pack.errors.length === 1 ? '' : 's'} could not be downloaded.</p>
              <ul className="small">
                {pack.errors.slice(0, 5).map((f) => <li key={f.rec.url}>{f.rec.page.split('/').pop()}: {f.message}</li>)}
                {pack.errors.length > 5 && <li>…and {pack.errors.length - 5} more.</li>}
              </ul>
              <MotionButton type="button" className="btn small" onClick={() => void downloadPack(pack.errors.map((f) => f.rec))}><ArrowClockwise />Retry failed files</MotionButton>
            </div>
          )}
        </>
      )}
      <p className="muted small prose">Recordings come from Lingua Libre (Wikimedia Commons) and Tatoeba under CC0, CC BY or CC BY-SA. The speaker is credited next to each recording.</p>
    </div>
  );
}
