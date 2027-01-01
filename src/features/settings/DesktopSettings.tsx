import { useEffect, useState } from 'react';
import { useApp } from '../../lib/store';
import type { Settings } from '../../lib/types';
import { isTauri } from '../../lib/env';
import { TIME_RE } from '../../lib/defaults';
import { DEFAULT_LOOKUP_HOTKEY, DEFAULT_QUICK_HOTKEY } from '../../lib/hotkeys';
import { useHotkeyReport } from '../../desktop/hotkeyStatus';
import { OS, type Os } from '../../lib/platform';
import { HotkeyInput } from '../../components/HotkeyInput';
import { NumberInput } from '../../components/NumberInput';
import { WarningCircle } from '../../components/icons';

const HOW_LOOK_UP_WORKS: Record<Os, string> = {
  windows: 'Select a Japanese or Korean word in any app and press the hotkey to see its reading and meaning. yuyomi copies the selection, reads it, then puts back the text that was on your clipboard.',
  mac: 'Copy a Japanese or Korean word in any app with ⌘C, then press the hotkey to see its reading and meaning.',
  linux: 'Select a Japanese or Korean word in any app and press the hotkey to see its reading and meaning. Your clipboard stays as it is.',
};

/** Settings > Desktop: global hotkeys (quick review, look up), gentle nudges and starting at sign-in. */
export function DesktopSettings() {
  const { state, update } = useApp();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const setTime = (key: 'quietStart' | 'quietEnd', v: string) => { if (TIME_RE.test(v)) set({ [key]: v }); };
  const report = useHotkeyReport();
  const desktop = isTauri();

  return (
    <div className="section form">
      <h2>Desktop</h2>
      <p className="section-desc">
        {desktop ? 'Study for a moment without opening the full app. These work while yuyomi runs, also from the system tray.' : 'These work in the desktop app only.'}
      </p>

      <h3>Quick review</h3>
      <p className="field-help desc">A small window with the cards that are due. Space shows the answer, 1 to 4 rates it, Esc closes.</p>
      <label className="check"><input type="checkbox" checked={s.quickReviewEnabled} disabled={!desktop} onChange={(e) => set({ quickReviewEnabled: e.target.checked })} /> Open quick review with a hotkey</label>
      <HotkeyInput
        label="Quick review hotkey"
        value={s.quickReviewHotkey}
        defaultValue={DEFAULT_QUICK_HOTKEY}
        taken={s.lookupEnabled ? { hotkey: s.lookupHotkey, by: 'Look up' } : null}
        registrationError={s.quickReviewEnabled ? report.quickReview : null}
        disabled={!desktop || !s.quickReviewEnabled}
        onChange={(hotkey) => set({ quickReviewHotkey: hotkey })}
      />

      <h3>Look up selected text</h3>
      <p className="field-help desc">
        {HOW_LOOK_UP_WORKS[OS]} It is never saved.
      </p>
      <label className="check"><input type="checkbox" checked={s.lookupEnabled} disabled={!desktop} onChange={(e) => set({ lookupEnabled: e.target.checked })} /> Look up the selection with a hotkey</label>
      <HotkeyInput
        label="Look up hotkey"
        value={s.lookupHotkey}
        defaultValue={DEFAULT_LOOKUP_HOTKEY}
        taken={s.quickReviewEnabled ? { hotkey: s.quickReviewHotkey, by: 'Quick review' } : null}
        registrationError={s.lookupEnabled ? report.lookup : null}
        disabled={!desktop || !s.lookupEnabled}
        onChange={(hotkey) => set({ lookupHotkey: hotkey })}
      />

      <h3>Gentle nudges</h3>
      <p className="field-help desc">
        A notification when cards are due while you are at your computer. Never during presentations, full-screen apps or
        quiet hours. Clicking it opens quick review.
      </p>
      <label className="check"><input type="checkbox" checked={s.nudgesEnabled} disabled={!desktop} onChange={(e) => set({ nudgesEnabled: e.target.checked })} /> Nudge me when cards are due</label>
      <div className="fields">
        <label className="field"><span className="field-label">At most per day</span>
          <NumberInput min={1} max={12} value={s.nudgesMaxPerDay} disabled={!desktop || !s.nudgesEnabled}
            onCommit={(n) => set({ nudgesMaxPerDay: n })} aria-describedby="h-nudge-max" />
          <span className="field-help" id="h-nudge-max">From 1 to 12</span></label>
        <label className="field"><span className="field-label">Minutes between nudges</span>
          <NumberInput min={15} max={720} step={15} value={s.nudgesGapMinutes} disabled={!desktop || !s.nudgesEnabled}
            onCommit={(n) => set({ nudgesGapMinutes: n })} aria-describedby="h-nudge-gap" />
          <span className="field-help" id="h-nudge-gap">From 15 to 720</span></label>
        <label className="field"><span className="field-label">Quiet from</span>
          <input type="time" value={s.quietStart} disabled={!desktop || !s.nudgesEnabled} onChange={(e) => setTime('quietStart', e.target.value)} aria-describedby="h-quiet" /></label>
        <label className="field"><span className="field-label">Quiet until</span>
          <input type="time" value={s.quietEnd} disabled={!desktop || !s.nudgesEnabled} onChange={(e) => setTime('quietEnd', e.target.value)} aria-describedby="h-quiet" /></label>
      </div>
      <p className="field-help desc" id="h-quiet">No nudges in quiet hours. The same time twice means no quiet hours. The daily reminder waits until a nudge is at least this long ago.</p>

      <h3>Start at sign-in</h3>
      <AutostartToggle disabled={!desktop} />
    </div>
  );
}

/**
 * The system itself remembers this (on Windows a Startup apps entry), so it is read from there instead of from saved settings:
 * it belongs to this computer, not to the progress you export.
 */
function AutostartToggle({ disabled }: { disabled: boolean }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (disabled) return;
    let cancelled = false;
    import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke<boolean>('autostart_get'))
      .then((on) => { if (!cancelled) setEnabled(on === true); })
      .catch((e: unknown) => { if (!cancelled) { setEnabled(false); setError(String(e)); } });
    return () => { cancelled = true; };
  }, [disabled]);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      setEnabled((await invoke<boolean>('autostart_set', { enabled: on })) === true);
    } catch (e) {
      setError(typeof e === 'string' ? e : 'Your system did not accept the change. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <label className="check">
        <input type="checkbox" checked={enabled === true} disabled={disabled || busy || enabled === null} onChange={(e) => void toggle(e.target.checked)} aria-describedby="h-autostart" />
        Start yuyomi when I sign in
      </label>
      <p className="field-help desc" id="h-autostart">It starts quietly in the system tray, so hotkeys, nudges and the reminder are ready.</p>
      {error && <p className="field-error" role="alert"><WarningCircle />{error}</p>}
    </>
  );
}
