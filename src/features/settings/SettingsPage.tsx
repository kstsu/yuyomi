import { useRef, useState } from 'react';
import { useApp, useLang, type SettingsTab } from '../../lib/store';
import { LANG_IDS, clampNum, parseProgressFile } from '../../lib/defaults';
import { LANGUAGES } from '../../languages';
import type { AppState, LangId, Level, Settings } from '../../lib/types';
import { type RestorableDecks, langList, readDeckFiles, withDeckFiles } from '../../lib/deckBackup';
import { readAllDecks, restoreDeckFile } from '../../lib/deckStore';
import { saveJsonFile } from '../../lib/exportFile';
import { isTauri } from '../../lib/env';
import { flushState, saveState } from '../../lib/storage';
import { AudioSettings } from './AudioSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { SoundSettings } from './SoundSettings';
import { DesktopSettings } from './DesktopSettings';
import { TypingSettings } from './TypingSettings';
import { ArrowCounterClockwise, Bell, CheckCircle, DownloadSimple, UploadSimple, WarningCircle } from '../../components/icons';
import { PageHeader } from '../../components/common';
import { MotionButton, RevealText, TabItem } from '../../components/motion';
import { Select } from '../../components/Select';

const TABS: readonly [SettingsTab, string][] = [
  ['language', 'Language'], ['goals', 'Daily goals'], ['appearance', 'Appearance'], ['sound', 'Sound'], ['desktop', 'Desktop'], ['backup', 'Backup'],
];

export function SettingsPage() {
  const { state, update, params } = useApp();
  const [tab, setTab] = useState<SettingsTab>(params.settingsTab ?? 'language');
  const { lang } = useLang();
  const s = state.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [notifyMsg, setNotifyMsg] = useState<string | null>(null);
  /** An import that parsed fine and is waiting for the user's explicit OK. Nothing is applied before that. */
  const [pendingImport, setPendingImport] = useState<{ state: AppState; files: RestorableDecks['files'] } | null>(null);
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));

  const setLevel = (id: Level) => {
    const l = lang.levels.find((x) => x.id === id)!;
    set({ level: id, showRomaji: l.showRomanization, showFurigana: l.showReadingAid });
  };

  const exportJson = async () => {
    try {
      const read = await readAllDecks(LANG_IDS.filter((l) => state.progress[l]?.decks?.length));
      const { backup, missing } = withDeckFiles(state, read.files);
      const saved = await saveJsonFile(JSON.stringify(backup, null, 2), `learn-languages-progress-${new Date().toISOString().slice(0, 10)}.json`);
      if (!saved) { setMsg(null); return; }
      const left = LANG_IDS.filter((l) => read.failed.includes(l) || missing.includes(l));
      setMsg(left.length
        ? { kind: 'error', text: `Progress exported to ${saved.name}, but the deck cards for ${langList(left)} could not be read and are not in the file.` }
        : { kind: 'ok', text: `Progress exported to ${saved.name}.` });
    } catch (e) {
      console.error('Export failed', e);
      setMsg({ kind: 'error', text: `Export failed: ${typeof e === 'string' ? e : e instanceof Error ? e.message : 'the file could not be saved.'} Your progress was not changed.` });
    }
  };
  const importJson = async (f: File) => {
    setPendingImport(null);
    let text: string;
    try { text = await f.text(); } catch { setMsg({ kind: 'error', text: 'Import failed: the file could not be read.' }); return; }
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { setMsg({ kind: 'error', text: 'Import failed: this is not a progress file from this app. Your current progress was not changed.' }); return; }
    try {
      const next = parseProgressFile(raw);
      const decks = readDeckFiles(raw, next);
      if (decks.failed.length) {
        setMsg({ kind: 'error', text: `Import stopped: the deck cards for ${langList(decks.failed)} in this file could not be read. Your current progress was not changed.` });
        return;
      }
      setPendingImport({ state: next, files: decks.files });
      setMsg(null);
    } catch (e) {
      setMsg({ kind: 'error', text: `Import failed: ${e instanceof Error ? e.message : 'unrecognized file.'} Your current progress was not changed.` });
    }
  };
  const applyImport = async () => {
    if (!pendingImport) return;
    const { state: next, files } = pendingImport;
    setPendingImport(null);
    // Deck files first: if the app stops halfway, the old progress is left next to new cards, which only costs
    // schedules the learner chose to replace. The other order would leave the backup's schedules next to old
    // cards and the app would drop them. A failed deck write must not stop the rest.
    const lost: LangId[] = [];
    for (const id of LANG_IDS) {
      const json = files[id];
      if (json === undefined) continue;
      try { await restoreDeckFile(id, json); } catch (e) { console.error('Could not restore decks', e); lost.push(id); }
    }
    saveState(next);
    const saved = flushState();
    update(() => next);
    await saved;
    setMsg(lost.length
      ? { kind: 'error', text: `Progress imported, but the deck cards for ${langList(lost)} could not be restored. Schedules for those decks may be lost.` }
      : { kind: 'ok', text: 'Progress imported.' });
  };
  /** Number inputs: NaN/empty must never reach the saved settings. */
  const setNum = (key: 'dailyGoalMinutes' | 'dailyGoalReviews' | 'newPerDay', raw: string, min: number, max: number) => {
    const n = clampNum(raw, min, max, s[key]);
    set({ [key]: Math.round(n) } as Partial<Settings>);
  };
  const testNotification = async () => {
    setNotifyMsg(null);
    if (!isTauri()) { setNotifyMsg('Reminders only work in the desktop app.'); return; }
    const n = await import('@tauri-apps/plugin-notification');
    let ok = await n.isPermissionGranted();
    if (!ok) ok = (await n.requestPermission()) === 'granted';
    if (ok) n.sendNotification({ title: 'Study reminder', body: 'This is what your daily reminder looks like.' });
    else setNotifyMsg('Notifications are turned off for this app in Windows settings.');
  };


  return (
    <section>
      <PageHeader title="Settings" sub="Changes are saved automatically." />
      <div className="tabs" role="tablist" aria-label="Settings">
        {TABS.map(([id, label]) => (
          <TabItem key={id} role="tab" aria-selected={tab === id} row="settings" active={tab === id} onClick={() => setTab(id)}>{label}</TabItem>
        ))}
      </div>
      <div className="settings">
      {tab === 'language' && <>
      <div className="section form">
        <h2>Language</h2>
        <p className="section-desc">Each language keeps its own flashcards and progress.</p>
        <div className="radio-cards" role="radiogroup" aria-label="Language">
          {LANGUAGES.map((l) => (
            <label key={l.id} className={`radio-card ${s.language === l.id ? 'sel' : ''} ${l.available ? '' : 'disabled'}`}>
              <input type="radio" name="lang" checked={s.language === l.id} disabled={!l.available} onChange={() => set({ language: l.id as LangId })} />
              <b lang={l.id}>{l.nativeName}</b><small>{l.name}{!l.available && ' (coming soon)'}</small>
            </label>
          ))}
        </div>
      </div>
      <div className="section form">
        <h2>Level</h2>
        <p className="section-desc">Your level decides which words and kanji you study and how much reading help you see.</p>
        <div className="radio-cards" role="radiogroup" aria-label="Level">
          {lang.levels.map((l) => (
            <label key={l.id} className={`radio-card ${s.level === l.id ? 'sel' : ''}`}>
              <input type="radio" name="level" checked={s.level === l.id} onChange={() => setLevel(l.id)} />
              <b>{l.label}</b><small>{l.description}</small>
            </label>
          ))}
        </div>
        <label className="check"><input type="checkbox" checked={s.showRomaji} onChange={(e) => set({ showRomaji: e.target.checked })} /> {lang.romanizationLabel}</label>
        <label className="check"><input type="checkbox" checked={s.showFurigana} onChange={(e) => set({ showFurigana: e.target.checked })} /> {lang.readingAidLabel}</label>
        {lang.id === 'ja' && <label className="check"><input type="checkbox" checked={s.showPitch} onChange={(e) => set({ showPitch: e.target.checked })} /> Show pitch accent</label>}
      </div>
      <TypingSettings />
      </>}
      {tab === 'goals' && <>
      <div className="section form">
        <h2>Daily goals</h2>
        <p className="section-desc">Small goals you keep beat big goals you drop.</p>
        <div className="fields">
          <label className="field"><span className="field-label">Minutes per day</span>
            <input type="number" min={1} max={240} value={s.dailyGoalMinutes} onChange={(e) => setNum('dailyGoalMinutes', e.target.value, 1, 240)} aria-describedby="h-min" />
            <span className="field-help" id="h-min">From 1 to 240</span></label>
          <label className="field"><span className="field-label">Reviews per day</span>
            <input type="number" min={1} max={1000} value={s.dailyGoalReviews} onChange={(e) => setNum('dailyGoalReviews', e.target.value, 1, 1000)} aria-describedby="h-rev" />
            <span className="field-help" id="h-rev">From 1 to 1000</span></label>
          <label className="field"><span className="field-label">New flashcards per day</span>
            <input type="number" min={0} max={100} value={s.newPerDay} onChange={(e) => setNum('newPerDay', e.target.value, 0, 100)} aria-describedby="h-new" />
            <span className="field-help" id="h-new">10 is a good start</span></label>
        </div>
      </div>
      <div className="section form">
        <h2>Reminder</h2>
        <p className="section-desc">Sent once a day if you have not reached your goal yet. Closing the window keeps the app in the system tray so the reminder still works. To quit, use Quit in the tray menu.</p>
        <label className="check"><input type="checkbox" checked={s.reminderEnabled} onChange={(e) => set({ reminderEnabled: e.target.checked })} /> Send a daily reminder</label>
        <div className="fields">
          <label className="field"><span className="field-label">Time</span>
            <input type="time" value={s.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} disabled={!s.reminderEnabled} /></label>
        </div>
        <MotionButton className="btn small" onClick={testNotification}><Bell />Send a test reminder</MotionButton>
        {notifyMsg && <p className="field-error" role="alert"><WarningCircle />{notifyMsg}</p>}
      </div>
      </>}
      {tab === 'appearance' && <>
      <AppearanceSettings />
      </>}
      {tab === 'sound' && <>
      <SoundSettings />
      <AudioSettings />
      <div className="section form">
        <h2>Speech recognition</h2>
        <p className="section-desc">The model that listens to you in Pronunciation practice. It runs on your computer.</p>
        <div className="fields">
          <div className="field wide"><span className="field-label" id="whisper-label">Whisper model</span>
            <Select value={s.whisperModel} onChange={(whisperModel) => set({ whisperModel })} aria-labelledby="whisper-label" options={[
              { value: 'base', label: 'Base (about 148 MB, faster)' },
              { value: 'small', label: 'Small (about 488 MB, more accurate)' },
            ]} /></div>
        </div>
      </div>
      </>}
      {tab === 'desktop' && <>
      <DesktopSettings />
      </>}
      {tab === 'backup' && <>
      <div className="section form">
        <h2>Backup</h2>
        <p className="section-desc">Your progress is stored only on this computer. Export a file to keep a copy or to move it to another computer.</p>
        <div className="row">
          <MotionButton className="btn" onClick={exportJson}><DownloadSimple />Export progress</MotionButton>
          <MotionButton className="btn" onClick={() => fileRef.current?.click()}><UploadSimple />Import progress</MotionButton>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJson(f); e.target.value = ''; }} />
          <MotionButton className="btn ghost" onClick={() => set({ onboarded: false })}><ArrowCounterClockwise />Show the welcome guide again</MotionButton>
        </div>
        {pendingImport && (
          <div className="banner warn" role="group" aria-label="Confirm import">
            <WarningCircle />
            <span className="banner-body">This file is valid. Replace <b>all</b> your current progress with it? This cannot be undone.</span>
            <MotionButton className="btn small danger" onClick={applyImport}>Replace my progress</MotionButton>
            <MotionButton className="btn small" onClick={() => setPendingImport(null)}>Cancel</MotionButton>
          </div>
        )}
        {msg && (msg.kind === 'error'
          ? <p className="field-error" role="alert"><WarningCircle />{msg.text}</p>
          : <RevealText className="feedback ok" role="status"><CheckCircle />{msg.text}</RevealText>)}
      </div>
      </>}
      </div>
    </section>
  );
}
