import { useEffect, useMemo, useRef, useState } from 'react';
import { checkStroke, samplePath, type Pt, type StrokeData } from '../lib/strokes';

interface Props { char: string; data: StrokeData; size?: number; onComplete?: (mistakes: number) => void }

/** Draw a character stroke by stroke; each stroke is checked against the reference data. */
export function DrawingCanvas({ char, data: STROKES, size = 300, onComplete }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState<{ pts: Pt[]; ok: boolean }[]>([]);
  const [msg, setMsg] = useState('Draw the first stroke.');
  const [guide, setGuide] = useState(true);
  const [mistakes, setMistakes] = useState(0);
  const current = useRef<Pt[] | null>(null);
  const paths = STROKES[char] ?? [];
  const refPts = useMemo(() => paths.map((d) => samplePath(d)), [char]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = size / 109;

  // A different character starts a fresh attempt (state adjusted during render, not in an effect).
  const [shownChar, setShownChar] = useState(char);
  if (shownChar !== char) { setShownChar(char); setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }

  const redraw = () => {
    const c = ref.current; if (!c) return;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, size, size);
    g.strokeStyle = '#30363d'; g.lineWidth = 1; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(size / 2, 0); g.lineTo(size / 2, size); g.moveTo(0, size / 2); g.lineTo(size, size / 2); g.stroke();
    g.setLineDash([]);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (guide) {
      g.lineWidth = 3 * scale; g.strokeStyle = 'rgba(139,148,158,0.18)';
      for (const p of refPts) line(g, p);
      const next = refPts[done.length];
      if (next) { g.strokeStyle = 'rgba(46,160,67,0.35)'; line(g, next); }
    }
    g.lineWidth = 4 * scale;
    for (const s of done) { g.strokeStyle = s.ok ? '#3fb950' : '#f85149'; line(g, s.pts); }
    if (current.current) { g.strokeStyle = '#e6edf3'; line(g, current.current); }
  };
  const line = (g: CanvasRenderingContext2D, pts: Pt[]) => {
    if (!pts.length) return;
    g.beginPath(); g.moveTo(pts[0].x * scale, pts[0].y * scale);
    for (const p of pts.slice(1)) g.lineTo(p.x * scale, p.y * scale);
    g.stroke();
  };
  useEffect(redraw);

  const toPt = (e: React.PointerEvent): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 109, y: ((e.clientY - r.top) / r.height) * 109 };
  };
  const finished = done.length >= paths.length;

  return (
    <div className="draw">
      <canvas ref={ref} width={size} height={size} className="draw-canvas"
        aria-label={`Drawing area for ${char}`}
        onPointerDown={(e) => { if (finished) return; ref.current!.setPointerCapture(e.pointerId); current.current = [toPt(e)]; redraw(); }}
        onPointerMove={(e) => { if (current.current) { current.current.push(toPt(e)); redraw(); } }}
        onPointerUp={() => {
          const pts = current.current; current.current = null;
          if (!pts || pts.length < 2) { redraw(); return; }
          const i = done.length;
          const res = checkStroke(refPts[i], pts);
          const next = [...done, { pts, ok: res.ok }];
          const m = mistakes + (res.ok ? 0 : 1);
          setDone(next); setMistakes(m);
          const strokeMsg = res.ok ? `Stroke ${i + 1} ✓` : res.reversed ? `Stroke ${i + 1}: right shape, wrong direction.` : `Stroke ${i + 1} doesn't match — check the animation.`;
          setMsg(strokeMsg);
          if (next.length >= paths.length) {
            setMsg(m === 0 ? 'Perfect! All strokes correct.' : `${res.ok ? '' : strokeMsg + ' '}Finished with ${m} stroke mistake${m > 1 ? 's' : ''}.`);
            onComplete?.(m);
          }
        }} />
      <p className="draw-msg" aria-live="polite">{msg} <span className="muted">({Math.min(done.length, paths.length)}/{paths.length} strokes)</span></p>
      <div className="row">
        <button type="button" className="btn small" onClick={() => setDone((d) => d.slice(0, -1))} disabled={!done.length}>Undo</button>
        <button type="button" className="btn small" onClick={() => { setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }}>Clear</button>
        <label className="check"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> Show guide</label>
      </div>
    </div>
  );
}
