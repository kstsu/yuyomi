import { useState, type InputHTMLAttributes } from 'react';
import { clampNum } from '../lib/defaults';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'min' | 'max' | 'onChange' | 'onBlur'> & {
  value: number;
  min: number;
  max: number;
  /** Receives a whole number between min and max. */
  onCommit: (value: number) => void;
};

/**
 * A number field the user can type into freely. A value in range is saved as it is typed; anything else (an empty
 * field, or "3" on the way to "30" when the minimum is 15) waits until the field loses focus or Enter is pressed,
 * then it is clamped into range.
 */
export function NumberInput({ value, min, max, onCommit, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const inRange = (raw: string) => raw.trim() !== '' && Number.isFinite(Number(raw)) && Number(raw) >= min && Number(raw) <= max;
  const commit = () => {
    if (draft === null) return;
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
        if (inRange(raw) && Math.round(Number(raw)) !== value) onCommit(Math.round(Number(raw)));
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        onKeyDown?.(e);
      }}
    />
  );
}
