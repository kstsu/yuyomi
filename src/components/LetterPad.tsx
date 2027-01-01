import { useState } from 'react';
import { PencilSimpleLine, Play } from './icons';
import type { StrokeData } from '../lib/strokes';
import { DrawingCanvas } from './DrawingCanvas';
import { StrokeOrder } from './StrokeOrder';
import { MotionButton } from './motion';

const SIZE = 360;
const PAIR_SIZE = 210;

export function LetterPad({ text, data, onDrawn }: { text: string; data: StrokeData; onDrawn?: () => void }) {
  const [drawing, setDrawing] = useState(false);
  const count = [...text].length;
  const canDraw = count === 1 && !!data[text];
  if (drawing && canDraw) {
    return (
      <DrawingCanvas char={text} data={data} size={SIZE} onComplete={onDrawn}
        actions={<MotionButton type="button" className="btn small" onClick={() => setDrawing(false)}><Play />Watch</MotionButton>} />
    );
  }
  return (
    <StrokeOrder text={text} data={data} size={count === 1 ? SIZE : PAIR_SIZE}
      actions={canDraw && <MotionButton type="button" className="btn small primary" onClick={() => setDrawing(true)}><PencilSimpleLine />Draw it</MotionButton>} />
  );
}
