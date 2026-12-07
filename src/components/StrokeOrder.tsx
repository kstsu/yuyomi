import { useState } from 'react';
import { ArrowCounterClockwise } from './icons';
import type { StrokeData } from '../lib/strokes';

/** Animated stroke order. Replays on click. */
export function StrokeOrder({ text, data: STROKES, size = 160, speed = 0.6 }: { text: string; data: StrokeData; size?: number; speed?: number }) {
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
              return <path key={i} d={d} pathLength={1} className="anim" style={{ animationDelay: `${delay}s`, animationDuration: `${speed}s` }} />;
            })}
          </svg>
        ))}
      </div>
      <button type="button" className="btn small" onClick={() => setRun((r) => r + 1)}><ArrowCounterClockwise />Replay strokes</button>
    </div>
  );
}
