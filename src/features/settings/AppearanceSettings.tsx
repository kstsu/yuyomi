import { useState } from 'react';
import { useApp } from '../../lib/store';
import type { HeatmapStyle, Settings, Theme } from '../../lib/types';
import { ACCENT_PRESETS, checkAccent, normalizeHex } from '../../lib/color';
import { Check, Desktop, Moon, Sun, WarningCircle, type Icon } from '../../components/icons';
import { MotionButton } from '../../components/motion';

const THEMES: [Theme, string, string, Icon][] = [
  ['system', 'Match my computer', 'Follows the Windows light or dark setting', Desktop],
  ['dark', 'Dark', 'Off-white text on ink-black paper', Moon],
  ['light', 'Light', 'Ink on off-white paper', Sun],
];

const HEATMAPS: [HeatmapStyle, string, string][] = [
  ['stamps', 'Stamps', 'A round seal for every day you studied'],
  ['squares', 'Squares', 'A grid of squares, like a contribution graph'],
];

/** Settings > Appearance: theme, the accent color and how the study record is drawn. */
export function AppearanceSettings() {
  const { state, update } = useApp();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const isPreset = ACCENT_PRESETS.some((p) => p.hex === s.accent);
  // The text field keeps what the user typed, even when it is not a color yet.
  const [draft, setDraft] = useState<string | null>(null);
  // The format error waits until the user leaves the field (or has typed a full color); after that it updates live.
  const [left, setLeft] = useState(false);
  const shown = draft ?? s.accent;
  const draftHex = normalizeHex(shown);
  const showError = !draftHex && (left || shown.replace('#', '').length >= 6);
  const resetDraft = () => { setDraft(null); setLeft(false); };
  const check = checkAccent(s.accent);

  const typeHex = (v: string) => {
    setDraft(v);
    const hex = normalizeHex(v);
    if (hex) set({ accent: hex });
  };

  return (
    <div className="section form">
      <h2>Appearance</h2>
      <p className="section-desc">Theme, accent color and how your study record looks.</p>

      <fieldset>
        <legend>Theme</legend>
        <div className="radio-cards" role="radiogroup" aria-label="Theme">
          {THEMES.map(([id, label, desc, ThemeIcon]) => (
            <label key={id} className={`radio-card ${s.theme === id ? 'sel' : ''}`}>
              <input type="radio" name="theme" checked={s.theme === id} onChange={() => set({ theme: id })} />
              <span className="rc-title"><ThemeIcon />{label}</span><small>{desc}</small>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Accent color</legend>
        <p className="field-help accent-help">Used for buttons, links, the active section and your study stamps.</p>
        <div className="swatches" role="radiogroup" aria-label="Accent color">
          {ACCENT_PRESETS.map((p) => (
            <label key={p.id} className={`swatch ${s.accent === p.hex ? 'sel' : ''}`}>
              <input type="radio" name="accent" checked={s.accent === p.hex} onChange={() => { resetDraft(); set({ accent: p.hex }); }} />
              <span className="swatch-chip" style={{ background: p.hex }} aria-hidden="true">{s.accent === p.hex && <Check />}</span>
              <span className="swatch-name">{p.label} <span lang="ja" className="muted">{p.native}</span></span>
            </label>
          ))}
        </div>
        <div className="custom-color">
          <label className="field" htmlFor="accent-hex">
            <span className="field-label">Custom color{isPreset ? '' : ' (in use)'}</span>
          </label>
          <div className="row">
            <input id="accent-hex" className="input hex-input" type="text" inputMode="text" spellCheck={false} autoComplete="off" maxLength={7}
              value={shown} onChange={(e) => typeHex(e.target.value)} onBlur={() => (draftHex ? resetDraft() : setLeft(true))}
              aria-invalid={showError} aria-describedby="accent-hex-help accent-hex-msg" />
            <input type="color" className="color-well" value={s.accent} onChange={(e) => { resetDraft(); set({ accent: e.target.value }); }} aria-label="Pick a custom color" />
          </div>
          <span className="field-help" id="accent-hex-help">A hex color such as #c8372d. Text color on buttons is chosen for you.</span>
          <div id="accent-hex-msg">
            {showError && <p className="field-error" role="alert"><WarningCircle />Enter six hex digits after #, for example #3f63ad.</p>}
            {draftHex && !check.ok && (
              <p className="field-warn" role="status"><WarningCircle />
                This color is hard to see on {check.light < 3 && check.dark < 3 ? 'both themes' : check.light < 3 ? 'the light theme' : 'the dark theme'} ({Math.min(check.light, check.dark).toFixed(1)}:1, 3:1 is needed).
                Buttons and stamps will be adjusted a little so they stay visible.
              </p>
            )}
          </div>
        </div>
        <div className="accent-preview" aria-hidden="true">
          <MotionButton className="btn primary small" tabIndex={-1}>Begin</MotionButton>
          <a href="#accent-hex" tabIndex={-1} onClick={(e) => e.preventDefault()}>A link</a>
          <span className="stamp-row">{[1, 2, 3, 4].map((l) => <i key={l} className={`stamp-dot l${l}`} />)}</span>
        </div>
      </fieldset>

      <fieldset>
        <legend>Study record style</legend>
        <div className="radio-cards" role="radiogroup" aria-label="Study record style">
          {HEATMAPS.map(([id, label, desc]) => (
            <label key={id} className={`radio-card ${s.heatmapStyle === id ? 'sel' : ''}`}>
              <input type="radio" name="heatmap" checked={s.heatmapStyle === id} onChange={() => set({ heatmapStyle: id })} />
              <span className="rc-title">{label}</span><small>{desc}</small>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
