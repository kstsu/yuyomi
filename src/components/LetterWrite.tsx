import type { ReactNode } from 'react';
import type { StrokeData } from '../lib/strokes';
import { useLang } from '../lib/store';
import { DrawingCanvas } from './DrawingCanvas';
import { CaretLeft, CaretRight } from './icons';
import { MotionButton } from './motion';
import { Split } from './Split';
import { StrokeOrder } from './StrokeOrder';

export function LetterWrite({ tabs, text, sound, data, hint, onPrevious, onNext }: {
  tabs: ReactNode; text: string; sound: string; data: StrokeData; hint: string; onPrevious: () => void; onNext: () => void;
}) {
  const { logActivity } = useLang();
  return (
    <Split top side={
      <div className="detail">
        <StrokeOrder text={text} data={data} size={360} />
        <div className="fc-reading"><span>{sound}</span></div>
        <p className="muted small">{hint}</p>
      </div>
    }>
      {tabs}
      <div className="write-head">
        <MotionButton className="btn small" onClick={onPrevious}><CaretLeft />Previous</MotionButton>
        <MotionButton className="btn small" onClick={onNext}>Next<CaretRight /></MotionButton>
      </div>
      <DrawingCanvas char={text} data={data} onComplete={() => logActivity({ reviews: 1 })} />
    </Split>
  );
}
