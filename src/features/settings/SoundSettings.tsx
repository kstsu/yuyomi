import { useApp } from '../../lib/store';
import type { Settings } from '../../lib/types';
import { playSound, setSoundConfig, type SoundName } from '../../lib/sounds';
import { SpeakerSimpleHigh } from '../../components/icons';
import { MotionButton } from '../../components/motion';

const SAMPLES: [SoundName, string][] = [['correct', 'Correct'], ['wrong', 'Wrong'], ['flip', 'Card flip'], ['goal', 'Daily goal']];

/** Settings > Sounds: on/off, volume and a preview of each sound. */
export function SoundSettings() {
  const { state, update } = useApp();
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const preview = (name: SoundName) => {
    // Apply the current slider value right away, before the settings effect runs.
    setSoundConfig(s.sounds, s.soundVolume);
    playSound(name, true);
  };
  return (
    <div className="section form">
      <h2>Sounds</h2>
      <p className="section-desc">Quiet sounds for right and wrong answers, card flips and reaching your daily goal. Made by the app, so they work offline.</p>
      <label className="check"><input type="checkbox" checked={s.sounds} onChange={(e) => set({ sounds: e.target.checked })} /> Play sounds</label>
      <div className="field volume-field">
        <label className="field-label" htmlFor="sound-volume">Volume</label>
        <div className="row">
          <input id="sound-volume" type="range" min={0} max={100} step={5} value={s.soundVolume} disabled={!s.sounds}
            onChange={(e) => set({ soundVolume: Number(e.target.value) })} aria-valuetext={`${s.soundVolume} percent`} />
          <span className="muted small num" aria-hidden="true">{s.soundVolume}%</span>
        </div>
      </div>
      <div className="row" role="group" aria-label="Preview sounds">
        {SAMPLES.map(([name, label]) => (
          <MotionButton key={name} className="btn small" onClick={() => preview(name)} disabled={!s.sounds || s.soundVolume === 0}>
            <SpeakerSimpleHigh />{label}
          </MotionButton>
        ))}
      </div>
    </div>
  );
}
