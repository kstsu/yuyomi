import { useState, type ReactNode } from 'react';
import { ArrowCounterClockwise } from './icons';
import type { StrokeData } from '../lib/strokes';
import { m } from 'motion/react';
import { MotionButton } from './motion';

/** Animated stroke order. Replays on click. `actions` sit beside the Replay button. */
export function StrokeOrder({ text, data: STROKES, size = 160, speed = 0.6, actions }: { text: string; data: StrokeData; size?: number; speed?: number; actions?: ReactNode }) {
  const [run, setRun] = useState(0);
  const chars = [...text].filter((c) => STROKES[c]);
  if (!chars.length) return <p className="muted">There is no stroke order diagram for {text} yet.</p>;
  let idx = 0;
  return (
    <div className="stroke-order">
      <div className="stroke-row" key={`${text}-${run}`}>
        {chars.map((c, ci) => (
          <svg key={ci} viewBox="0 0 109 109" width={size} height={size} role="img" aria-label={`Stroke order for ${c}`} className="stroke-svg">
            <line x1="54.5" y1="0" x2="54.5" y2="109" className="guide" />
            <line x1="0" y1="54.5" x2="109" y2="54.5" className="guide" />
            {STROKES[c].map((d, i) => <path key={'g' + i} d={d} className="ghost" />)}
            {STROKES[c].map((d, i) => {
              const delay = idx++ * speed;
              return (
                <m.path key={i} d={d} className="anim" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ pathLength: { delay, duration: speed, ease: 'easeInOut' }, opacity: { delay, duration: 0.01 } }} />
              );
            })}
          </svg>
        ))}
      </div>
      <div className="row">
        <MotionButton type="button" className="btn small" onClick={() => setRun((r) => r + 1)}><ArrowCounterClockwise />Replay strokes</MotionButton>
        {actions}
      </div>
    </div>
  );
}
