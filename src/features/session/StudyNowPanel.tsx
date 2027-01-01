import { useId } from 'react';
import './session.css';
import { Cat } from '../../components/Cat';
import { ArrowRight } from '../../components/icons';
import { MotionButton } from '../../components/motion';
import type { PanelCopy } from './panelCopy';

export function StudyNowPanel({ copy, onOpen }: { copy: PanelCopy; onOpen: (target: PanelCopy['action']) => void }) {
  const linesId = useId();
  return (
    <div className="hero">
      <Cat />
      <h1>{copy.title}</h1>
      <p id={linesId}>{copy.lines.map((l) => <span key={l}>{l}</span>)}</p>
      <MotionButton className="btn primary large" onClick={() => onOpen(copy.action)} aria-describedby={linesId}>
        {copy.button}<ArrowRight />
      </MotionButton>
    </div>
  );
}
