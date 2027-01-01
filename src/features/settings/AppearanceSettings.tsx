import { useState, type ReactNode } from 'react';
import { useApp, useLang } from '../../lib/store';
import type { HeatmapStyle, LangId, MenuLabels, Settings, Theme } from '../../lib/types';
import { ACCENT_PRESETS, INK_ACCENT, checkAccent, normalizeHex } from '../../lib/color';
import { Check, WarningCircle } from '../../components/icons';
import { ChosenLine, MotionButton } from '../../components/motion';

const THEMES: [Theme, string][] = [['system', 'Match my computer'], ['light', 'Light'], ['dark', 'Dark']];
const HEATMAPS: [HeatmapStyle, string][] = [['squares', 'Squares'], ['stamps', 'Stamps']];
const MENUS: [MenuLabels, string][] = [['characters', 'Characters'], ['english', 'English']];

/** What the menu holds for each choice, in the language being studied. */
const MENU_WORDS: Record<LangId, string> = { ja: '今 学 文', ko: '오늘 공부 문법' };

/** One setting on a line: its name on the left, its choices on the right with the chosen one underlined. */
function ChoiceRow<T extends string>({ name, label, help, options, value, onChange }: {
  name: string; label: string; help?: ReactNode; options: [T, string][]; value: T; onChange: (value: T) => void;
}) {
  return (
    <div className="set-row">
      <span id={`${name}-label`}>{label}{help && <small>{help}</small>}</span>
      <div className="choices" role="radiogroup" aria-labelledby={`${name}-label`}>
        {options.map(([id, text]) => (
          <label key={id} className={`choice${value === id ? ' sel' : ''}`}>
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />{text}{value === id && <ChosenLine row={name} />}
          </label>
        ))}
      </div>
    </div>
  );
}

/** Settings > Appearance: theme, the menu's names, the accent color and how the study record is drawn. */
export function AppearanceSettings() {
  const { state, update } = useApp();
  const { lang } = useLang();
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
      <h2 className="sr-only">Appearance</h2>
      <ChoiceRow name="theme" label="Theme" options={THEMES} value={s.theme} onChange={(theme) => set({ theme })} />
      <ChoiceRow name="menu-labels" label="Menu names" options={MENUS} value={s.menuLabels} onChange={(menuLabels) => set({ menuLabels })}
        help={s.menuLabels === 'characters' ? <><span lang={lang.id}>{MENU_WORDS[lang.id]}</span>, with English when you point at one</> : 'Today, Study, Grammar'} />
      <ChoiceRow name="heatmap" label="Study record" options={HEATMAPS} value={s.heatmapStyle} onChange={(heatmapStyle) => set({ heatmapStyle })}
        help={s.heatmapStyle === 'stamps' ? 'A round stamp for every day you studied' : 'A grid of squares, one for each day'} />

      <fieldset className="accent-field">
        <legend>Accent color</legend>
        <p className="field-help accent-help">Used for buttons, links and your study record. Ink means no color: black on light, off-white on dark.</p>
        <div className="swatches" role="radiogroup" aria-label="Accent color">
          {ACCENT_PRESETS.map((p) => (
            <label key={p.id} className={`swatch ${s.accent === p.hex ? 'sel' : ''}`}>
              <input type="radio" name="accent" checked={s.accent === p.hex} onChange={() => { resetDraft(); set({ accent: p.hex }); }} />
              <span className="swatch-chip" style={{ background: p.hex === INK_ACCENT ? 'var(--color-text)' : p.hex, color: p.hex === INK_ACCENT ? 'var(--color-bg)' : undefined }} aria-hidden="true">{s.accent === p.hex && <Check />}</span>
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
    </div>
  );
}
