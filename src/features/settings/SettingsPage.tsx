import { useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { clampNum, normalizeState } from '../../lib/defaults';
import { LANGUAGES } from '../../languages';
import type { LangId, Level, Settings } from '../../lib/types';
import { isTauri } from '../../lib/storage';
import { AudioSettings } from './AudioSettings';

export function SettingsPage() {
  const { state, update } = useApp();
  const { lang } = useLang();
  const s = state.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  /** An import that parsed fine and is waiting for the user's explicit OK. Nothing is applied before that. */
  const [pendingImport, setPendingImport] = useState<ReturnType<typeof normalizeState> | null>(null);
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));

  const setLevel = (id: Level) => {
    const l = lang.levels.find((x) => x.id === id)!;
    set({ level: id, showRomaji: l.showRomanization, showFurigana: l.showReadingAid });
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `learn-languages-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const importJson = async (f: File) => {
    setPendingImport(null);
    let text: string;
    try { text = await f.text(); } catch { setMsg('Import failed: the file could not be read.'); return; }
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { setMsg('Import failed: this file is not valid JSON, so it is not a progress export. Your current progress was not changed.'); return; }
    try {
      setPendingImport(normalizeState(raw));
      setMsg(null);
    } catch (e) {
      setMsg(`Import failed: ${e instanceof Error ? e.message : 'unrecognized file'} Your current progress was not changed.`);
    }
  };
  const applyImport = () => {
    if (!pendingImport) return;
    update(() => pendingImport);
    setPendingImport(null);
    setMsg('Progress imported.');
  };
  /** Number inputs: NaN/empty must never reach the saved settings. */
  const setNum = (key: 'dailyGoalMinutes' | 'dailyGoalReviews' | 'newPerDay', raw: string, min: number, max: number) => {
    const n = clampNum(raw, min, max, s[key]);
    set({ [key]: Math.round(n) } as Partial<Settings>);
  };
  const testNotification = async () => {
    if (!isTauri()) { setMsg('Notifications work in the desktop app.'); return; }
    const n = await import('@tauri-apps/plugin-notification');
    let ok = await n.isPermissionGranted();
    if (!ok) ok = (await n.requestPermission()) === 'granted';
    if (ok) n.sendNotification({ title: 'Study reminder', body: 'This is what your daily reminder looks like.' });
    else setMsg('Notifications are blocked in Windows settings.');
  };

  return (
    <section>
      <h1>Settings</h1>
      <div className="card form">
        <h2>Language</h2>
        <div className="radio-cards">
          {LANGUAGES.map((l) => (
            <label key={l.id} className={`radio-card ${s.language === l.id ? 'sel' : ''} ${l.available ? '' : 'disabled'}`}>
              <input type="radio" name="lang" checked={s.language === l.id} disabled={!l.available} onChange={() => set({ language: l.id as LangId })} />
              <b lang={l.id}>{l.nativeName}</b> {l.name}{!l.available && <small> — coming soon</small>}
            </label>
          ))}
        </div>
        <p className="muted small">Each language keeps its own flashcards and progress.</p>
      </div>
      <div className="card form">
        <h2>Level</h2>
        <div className="radio-cards">
          {lang.levels.map((l) => (
            <label key={l.id} className={`radio-card ${s.level === l.id ? 'sel' : ''}`}>
              <input type="radio" name="level" checked={s.level === l.id} onChange={() => setLevel(l.id)} />
              <b>{l.label}</b><small>{l.description}</small>
            </label>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={s.showRomaji} onChange={(e) => set({ showRomaji: e.target.checked })} /> {lang.romanizationLabel}</label>
        <label className="check"><input type="checkbox" checked={s.showFurigana} onChange={(e) => set({ showFurigana: e.target.checked })} /> {lang.readingAidLabel}</label>
      </div>
      <div className="card form">
        <h2>Daily goals</h2>
        <label>Minutes per day <input type="number" min={1} max={240} value={s.dailyGoalMinutes} onChange={(e) => setNum('dailyGoalMinutes', e.target.value, 1, 240)} /></label>
        <label>Reviews per day <input type="number" min={1} max={1000} value={s.dailyGoalReviews} onChange={(e) => setNum('dailyGoalReviews', e.target.value, 1, 1000)} /></label>
        <label>New flashcards per day <input type="number" min={0} max={100} value={s.newPerDay} onChange={(e) => setNum('newPerDay', e.target.value, 0, 100)} /></label>
      </div>
      <div className="card form">
        <h2>Reminder</h2>
        <label className="check"><input type="checkbox" checked={s.reminderEnabled} onChange={(e) => set({ reminderEnabled: e.target.checked })} /> Daily reminder notification</label>
        <label>Time <input type="time" value={s.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} disabled={!s.reminderEnabled} /></label>
        <p className="muted small">The reminder fires once a day if you haven't reached your goal. Closing the window keeps the app in the system tray so reminders still work; use the tray menu → Quit to exit.</p>
        <button className="btn small" onClick={testNotification}>Send a test notification</button>
      </div>
      <AudioSettings />
      <div className="card form">
        <h2>Speech recognition</h2>
        <label>Whisper model{' '}
          <select value={s.whisperModel} onChange={(e) => set({ whisperModel: e.target.value as Settings['whisperModel'] })}>
            <option value="base">base (~148 MB, faster)</option>
            <option value="small">small (~488 MB, more accurate)</option>
          </select>
        </label>
      </div>
      <div className="card form">
        <h2>Backup</h2>
        <div className="row">
          <button className="btn" onClick={exportJson}>Export progress (JSON)</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import progress…</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} />
          <button className="btn" onClick={() => set({ onboarded: false })}>Re-run welcome guide</button>
        </div>
        {pendingImport && (
          <div className="banner warn" role="group" aria-label="Confirm import">
            <span>This file is valid. Replace <b>all</b> current progress with it? This cannot be undone.</span>
            <button className="btn small danger" onClick={applyImport}>Replace my progress</button>
            <button className="btn small" onClick={() => setPendingImport(null)}>Cancel</button>
          </div>
        )}
        {msg && <p role="status">{msg}</p>}
      </div>
    </section>
  );
}
