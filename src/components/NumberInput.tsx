import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { clampNum } from '../lib/defaults';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max' | 'onChange' | 'onBlur'> & {
  value: number;
  min: number;
  max: number;
  /** Receives a whole number between min and max. */
  onCommit: (value: number) => void;
};

/** How long typing must pause before a value in range is saved ("2" on the way to "20" is not saved on its own). */
const SETTLE_MS = 400;

/**
 * A number field the user can type into freely. A value in range is saved once typing pauses (or at once on blur or
 * Enter); anything else (an empty field, or "3" on the way to "30" when the minimum is 15) waits until the field
 * loses focus or Enter is pressed, then it is clamped into range.
 */
export function NumberInput({ value, min, max, onCommit, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<number | null>(null);
  const latest = useRef({ value, onCommit });
  useEffect(() => { latest.current = { value, onCommit }; });
  const cancelTimer = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; pending.current = null; };
  // Leaving the page within the pause must not lose the typed value.
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    const n = pending.current;
    if (n !== null && n !== latest.current.value) latest.current.onCommit(n);
  }, []);
  const inRange = (raw: string) => raw.trim() !== '' && Number.isFinite(Number(raw)) && Number(raw) >= min && Number(raw) <= max;
  const commit = () => {
    if (draft === null) return;
    cancelTimer();
    const next = Math.round(clampNum(draft, min, max, value));
    setDraft(null);
    if (next !== value) onCommit(next);
  };
  return (
    <input
      {...rest}
      type="number"
      min={min}
      max={max}
      value={draft ?? String(value)}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        cancelTimer();
        if (!inRange(raw)) return;
        const n = Math.round(Number(raw));
        if (n === value) return;
        pending.current = n;
        timer.current = setTimeout(() => { timer.current = null; pending.current = null; latest.current.onCommit(n); }, SETTLE_MS);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        onKeyDown?.(e);
      }}
    />
  );
}
