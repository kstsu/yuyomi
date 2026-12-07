import { useEffect, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { cacheNative, clearNativeCache, deleteEngine, play, ttsStatus, type TtsStatus } from '../../lib/audio';
import { isTauri } from '../../lib/storage';
import { EngineSetup } from '../../components/VoiceCheck';
import { ProgressBar } from '../../components/common';
import type { Settings } from '../../lib/types';

const mb = (n: number) => `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} MB`;

export function AudioSettings() {
  const { state, update } = useApp();
  const { lang } = useLang();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const [status, setStatus] = useState<TtsStatus | null>(null);
  const [pack, setPack] = useState<{ done: number; total: number; failed: number } | null>(null);
  const refresh = () => { void ttsStatus().then(setStatus).catch(() => setStatus(null)); };
  useEffect(refresh, []);

  const recs = Object.values(lang.nativeAudio).flat();
  const packBytes = recs.reduce((n, r) => n + (r.b ?? 150_000), 0);
  const voice = s.voices[lang.id] ?? 0;

  const downloadPack = async () => {
    let failed = 0;
    setPack({ done: 0, total: recs.length, failed });
    for (let i = 0; i < recs.length; i++) {
      try { await cacheNative(recs[i].url); } catch { failed++; }
      setPack({ done: i + 1, total: recs.length, failed });
    }
    refresh();
  };

  return (
    <div className="card form">
      <h2>Audio</h2>
      <p className="muted small">Order used: native-speaker recording → offline voice → Windows voice (only if installed for this language).</p>
      <div className="radio-cards">
        {([['auto', 'Best available', 'Native recordings first, then the offline voice'], ['engine', 'Offline voice only', 'Consistent voice, skip recordings'], ['system', 'Windows voices', 'Needs the language\'s speech pack']] as [Settings['audioSource'], string, string][]).map(([id, l, d]) => (
          <label key={id} className={`radio-card ${s.audioSource === id ? 'sel' : ''}`}>
            <input type="radio" name="audio-src" checked={s.audioSource === id} onChange={() => set({ audioSource: id })} />
            <b>{l}</b><small>{d}</small>
          </label>
        ))}
      </div>

      <h3>Offline voice (Supertonic 3 — Japanese & Korean)</h3>
      {!isTauri() ? <p className="muted">Available in the desktop app.</p> : !status ? <p className="muted">Checking…</p> : status.installed ? (
        <>
          <p>Installed · {mb(status.engine_bytes)} · generated-audio cache {mb(status.cache_bytes)}</p>
          <label>{lang.name} voice{' '}
            <select value={voice} onChange={(e) => set({ voices: { ...s.voices, [lang.id]: Number(e.target.value) } })}>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>Voice {i + 1}</option>)}
            </select>
          </label>
          <div className="row">
            <button className="btn small" onClick={() => play({ text: lang.pronunciationPool()[0]?.reading ?? '', lang: lang.id, locale: lang.ttsLocale }, { settings: { ...s, audioSource: 'engine' }, native: {} }).catch((e) => alert(String(e)))}>▶ Preview voice</button>
            <button className="btn small" onClick={async () => { if (confirm('Delete the offline voice and its cache?')) { await deleteEngine(); refresh(); } }}>Delete offline voice</button>
          </div>
        </>
      ) : <EngineSetup onDone={refresh} />}

      <h3>Native-speaker recordings ({lang.name})</h3>
      <p>{Object.keys(lang.nativeAudio).length} words/sentences have a recording ({recs.length} files, about {mb(packBytes)}). They download automatically when played; download them all to use offline.</p>
      {isTauri() && (
        <>
          {status && <p className="muted small">Cached on disk: {mb(status.native_bytes)}</p>}
          {pack && pack.done < pack.total ? (
            <><p>Downloading {pack.done} / {pack.total}…</p><ProgressBar value={pack.done} max={pack.total} label="Audio pack progress" /></>
          ) : (
            <div className="row">
              <button className="btn small" onClick={downloadPack} disabled={!recs.length}>Download native audio pack</button>
              <button className="btn small" onClick={async () => { await clearNativeCache(); refresh(); }}>Delete cached recordings</button>
              {pack && <span className="muted small">Done{pack.failed ? `, ${pack.failed} failed` : ''}.</span>}
            </div>
          )}
        </>
      )}
      <p className="muted small">Recordings come from Lingua Libre (Wikimedia Commons) and Tatoeba under CC0 / CC BY / CC BY-SA; the speaker is credited next to each recording.</p>
    </div>
  );
}
