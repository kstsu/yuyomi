import { useEffect, useRef, type ReactNode } from 'react';
import { Trash } from '../../components/icons';
import { MotionButton, Reveal } from '../../components/motion';

/**
 * Asks before something is deleted for good, in place (like clearing the mistakes notebook). Focus starts on
 * Cancel, Escape cancels, and the delete button names what it deletes.
 */
export function ConfirmDelete({ label, children, confirmLabel, busy, onConfirm, onCancel }: {
  label: string;
  children: ReactNode;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => { cancel.current?.focus(); }, []);
  return (
    <Reveal className="banner warn deck-confirm" role="group" aria-label={label}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onCancel(); } }}>
      <Trash />
      <span className="banner-body">{children}</span>
      <MotionButton className="btn small danger" disabled={busy} onClick={onConfirm}><Trash />{busy ? 'Deleting...' : confirmLabel}</MotionButton>
      <MotionButton ref={cancel} className="btn small" onClick={onCancel}>Cancel</MotionButton>
    </Reveal>
  );
}
