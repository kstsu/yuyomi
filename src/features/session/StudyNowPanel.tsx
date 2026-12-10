import { useId } from 'react';
import './session.css';
import { ArrowRight } from '../../components/icons';
import { MotionButton } from '../../components/motion';
import type { PanelCopy } from './panelCopy';

/** The first thing on Today: one large button that runs the daily session, with how long it takes. */
export function StudyNowPanel({ copy, onOpen }: { copy: PanelCopy; onOpen: (target: PanelCopy['action']) => void }) {
  const hintId = useId();
  return (
    <div className="study-now">
      {copy.lead && <p className="study-now-lead">{copy.lead}</p>}
      <div className="study-now-row">
        <MotionButton className="btn primary large study-now-btn" onClick={() => onOpen(copy.action)} aria-describedby={hintId}>
          {copy.button}<ArrowRight />
        </MotionButton>
        <span id={hintId} className="study-now-hint">{copy.hint}</span>
      </div>
    </div>
  );
}
