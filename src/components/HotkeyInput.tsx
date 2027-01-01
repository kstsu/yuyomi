import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { hotkeyFromEvent, hotkeyLabel, hotkeyParts, SYSTEM_KEY } from '../lib/hotkeys';
import { OS } from '../lib/platform';
import { pauseHotkeys } from '../desktop/hotkeyStatus';
import { ArrowCounterClockwise, WarningCircle } from './icons';
import { MotionButton } from './motion';

interface Props {
  label: string;
  value: string;
  defaultValue: string;
  /** The other feature's hotkey, so both can't use the same keys. */
  taken: { hotkey: string; by: string } | null;
  /** Set when the system refused the saved keys (e.g. another app already uses them). */
  registrationError: string | null;
  disabled?: boolean;
  onChange: (hotkey: string) => void;
}

const Keys = ({ hotkey }: { hotkey: string }) => (
  <span className="hotkey-keys" aria-hidden="true">{hotkeyParts(hotkey).map((k) => <kbd key={k}>{k}</kbd>)}</span>
);

/**
 * Records a global hotkey: press "Change", then the new keys. Esc or leaving the field cancels. While recording, the
 * app's global hotkeys are paused, so pressing the current keys reaches this field instead of opening quick review.
 */
export function HotkeyInput({ label, value, defaultValue, taken, registrationError, disabled, onChange }: Props) {
  const id = useId();
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!recording) return;
    recorder.current?.focus();
    void pauseHotkeys(true);
    return () => { void pauseHotkeys(false); };
  }, [recording]);

  const stop = () => setRecording(false);
  const start = () => { setError(null); setRecording(true); };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    if (e.key === 'Tab') { stop(); return; } // let focus move on
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) { setError(null); stop(); return; }
    if (e.repeat) return;
    const r = hotkeyFromEvent(e.nativeEvent);
    if (!r) return; // only modifiers so far
    if (!r.ok) { setError(r.error); return; }
    if (taken && r.hotkey === taken.hotkey) { setError(`${taken.by} already uses these keys. Pick other keys.`); return; }
    setError(null);
    stop();
    if (r.hotkey !== value) onChange(r.hotkey);
  };

  const message = error ?? (!recording ? registrationError : null);
  const helpId = `${id}-help`;
  const errId = `${id}-err`;
  return (
    <div className="field hotkey-field">
      <span className="field-label" id={`${id}-label`}>{label}</span>
      <div className="row">
        <MotionButton
          ref={recorder}
          className={`btn hotkey-recorder ${recording ? 'recording' : ''}`}
          disabled={disabled}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-describedby={message ? `${errId} ${helpId}` : helpId}
          aria-invalid={message ? true : undefined}
          onClick={() => (recording ? stop() : start())}
          onKeyDown={onKeyDown}
          onBlur={stop}
        >
          <span id={`${id}-value`} className={recording ? 'hotkey-prompt' : 'sr-only'}>
            {recording ? 'Press the new keys' : hotkeyLabel(value)}
          </span>
          {!recording && <Keys hotkey={value} />}
        </MotionButton>
        {!recording && (
          <MotionButton className="btn small ghost" disabled={disabled} aria-label={`Change ${label}`} onClick={start}>Change</MotionButton>
        )}
        {!recording && value !== defaultValue && (
          <MotionButton className="btn small ghost" disabled={disabled} aria-label={`Reset ${label}`} onClick={() => { setError(null); onChange(defaultValue); }}>
            <ArrowCounterClockwise />Reset
          </MotionButton>
        )}
      </div>
      <span className="field-help" id={helpId} aria-live="polite">
        {recording ? `Hold Ctrl, Alt, Shift or ${SYSTEM_KEY[OS]} and press a letter, number or F-key. Esc cancels.` : 'Works in any app while yuyomi runs.'}
      </span>
      {message && <p className="field-error" id={errId} role="alert"><WarningCircle />{message}</p>}
    </div>
  );
}
