import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { DECK_LIMITS, type CardInput } from '../../lib/customDecks';
import { isImeKey } from '../../lib/imeKey';
import { FloppyDisk, WarningCircle } from '../../components/icons';
import { MotionButton } from '../../components/motion';

type FieldKey = keyof CardInput;
const EMPTY: Required<CardInput> = { front: '', back: '', reading: '', notes: '' };

/** "180 of 200" once a field is close to its limit (the input itself stops at the limit). */
function Counter({ id, value, max }: { id: string; value: string; max: number }) {
  if (value.length < max * 0.8) return null;
  return <span id={id} className="field-help deck-counter">{value.length} of {max} characters</span>;
}

/**
 * Add or edit one card. Front and back are needed; reading and notes are optional. Enter in a one-line field saves,
 * Escape cancels. After adding, the form clears and the front is focused again for the next card.
 */
export function CardForm({ initial, title, saveLabel, busy, onSave, onCancel }: {
  initial?: CardInput;
  title: string;
  saveLabel: string;
  busy: boolean;
  /** Resolves true when saved. */
  onSave: (input: CardInput) => Promise<boolean>;
  onCancel: () => void;
}) {
  const id = useId();
  const [v, setV] = useState<Required<CardInput>>({ ...EMPTY, ...initial });
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const front = useRef<HTMLInputElement>(null);
  const back = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { front.current?.focus(); }, []);

  const set = (k: FieldKey, value: string) => {
    setV((x) => ({ ...x, [k]: value }));
    // Once a field showed an error, it clears as soon as the field is fixed.
    if (errors[k] && value.trim()) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const next: Partial<Record<FieldKey, string>> = {};
    if (!v.front.trim()) next.front = 'Write the front of the card.';
    if (!v.back.trim()) next.back = 'Write the back of the card.';
    setErrors(next);
    if (next.front) { front.current?.focus(); return; }
    if (next.back) { back.current?.focus(); return; }
    const saved = await onSave(v);
    if (saved && !initial) { setV(EMPTY); front.current?.focus(); }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !isImeKey(e.nativeEvent)) { e.preventDefault(); onCancel(); }
  };

  const describe = (k: FieldKey, help?: boolean) => [errors[k] && `${id}-${k}-err`, help && `${id}-${k}-help`, `${id}-${k}-count`].filter(Boolean).join(' ');

  return (
    <form className="deck-form" onSubmit={(e) => void submit(e)} onKeyDown={onKey} aria-labelledby={`${id}-title`} noValidate>
      <h2 id={`${id}-title`}>{title}</h2>
      <div className="deck-form-grid">
        <div className="field">
          <label className="field-label" htmlFor={`${id}-front`}>Front</label>
          <input ref={front} id={`${id}-front`} type="text" className="input" value={v.front} maxLength={DECK_LIMITS.front} autoComplete="off"
            aria-invalid={!!errors.front} aria-describedby={describe('front', true)} onChange={(e) => set('front', e.target.value)} />
          <span id={`${id}-front-help`} className="field-help">What you see first, like a word or a question.</span>
          {errors.front && <p id={`${id}-front-err`} className="field-error"><WarningCircle />{errors.front}</p>}
          <Counter id={`${id}-front-count`} value={v.front} max={DECK_LIMITS.front} />
        </div>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-reading`}>Reading <span className="muted">(optional)</span></label>
          <input id={`${id}-reading`} type="text" className="input" value={v.reading} maxLength={DECK_LIMITS.reading} autoComplete="off"
            aria-describedby={describe('reading', true)} onChange={(e) => set('reading', e.target.value)} />
          <span id={`${id}-reading-help`} className="field-help">How the front is read, for example in kana or hangul.</span>
          <Counter id={`${id}-reading-count`} value={v.reading} max={DECK_LIMITS.reading} />
        </div>
        <div className="field deck-form-wide">
          <label className="field-label" htmlFor={`${id}-back`}>Back</label>
          <textarea ref={back} id={`${id}-back`} rows={2} value={v.back} maxLength={DECK_LIMITS.back}
            aria-invalid={!!errors.back} aria-describedby={describe('back')} onChange={(e) => set('back', e.target.value)} />
          {errors.back && <p id={`${id}-back-err`} className="field-error"><WarningCircle />{errors.back}</p>}
          <Counter id={`${id}-back-count`} value={v.back} max={DECK_LIMITS.back} />
        </div>
        <div className="field deck-form-wide">
          <label className="field-label" htmlFor={`${id}-notes`}>Notes <span className="muted">(optional)</span></label>
          <textarea id={`${id}-notes`} rows={2} value={v.notes} maxLength={DECK_LIMITS.notes}
            aria-describedby={describe('notes')} onChange={(e) => set('notes', e.target.value)} />
          <Counter id={`${id}-notes-count`} value={v.notes} max={DECK_LIMITS.notes} />
        </div>
      </div>
      <div className="row">
        <MotionButton type="submit" className="btn primary" disabled={busy}><FloppyDisk />{busy ? 'Saving...' : saveLabel}</MotionButton>
        <MotionButton type="button" className="btn ghost" onClick={onCancel}>Cancel <kbd>Esc</kbd></MotionButton>
      </div>
    </form>
  );
}
