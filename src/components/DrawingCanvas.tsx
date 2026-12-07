import { useEffect, useMemo, useRef, useState } from 'react';
import { checkStroke, samplePath, type Pt, type StrokeData } from '../lib/strokes';
import { MotionButton } from './motion';

interface Props { char: string; data: StrokeData; size?: number; onComplete?: (mistakes: number) => void }

type Palette = Record<'guide' | 'ghost' | 'accent' | 'danger' | 'text', string>;

/** Canvas can't use CSS variables directly: resolve the theme tokens (light-dark() values) to concrete colors. */
function readPalette(el: HTMLElement): Palette {
  const probe = document.createElement('span');
  probe.hidden = true;
  el.appendChild(probe);
  const read = (token: string) => { probe.style.color = `var(${token})`; return getComputedStyle(probe).color; };
  const p = { guide: read('--color-stroke-guide'), ghost: read('--color-stroke-ghost'), accent: read('--color-accent'), danger: read('--color-danger'), text: read('--color-text') };
  probe.remove();
  return p;
}

/** Re-render when the OS switches between light and dark (the app's own theme setting re-renders anyway). */
function useSchemeChange() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = () => setTick((n) => n + 1);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
}

/** Draw a character stroke by stroke; each stroke is checked against the reference data. */
export function DrawingCanvas({ char, data: STROKES, size = 300, onComplete }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState<{ pts: Pt[]; ok: boolean }[]>([]);
  const [msg, setMsg] = useState('Draw the first stroke.');
  const [guide, setGuide] = useState(true);
  const [mistakes, setMistakes] = useState(0);
  const current = useRef<Pt[] | null>(null);
  const palette = useRef<Palette | null>(null);
  useSchemeChange();
  const paths = STROKES[char] ?? [];
  const refPts = useMemo(() => paths.map((d) => samplePath(d)), [char]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = size / 109;

  // A different character starts a fresh attempt (state adjusted during render, not in an effect).
  const [shownChar, setShownChar] = useState(char);
  if (shownChar !== char) { setShownChar(char); setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }

  const redraw = (fresh = false) => {
    const c = ref.current; if (!c) return;
    if (fresh || !palette.current) palette.current = readPalette(c.parentElement ?? c);
    const col = palette.current;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, size, size);
    g.strokeStyle = col.guide; g.lineWidth = 1; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(size / 2, 0); g.lineTo(size / 2, size); g.moveTo(0, size / 2); g.lineTo(size, size / 2); g.stroke();
    g.setLineDash([]);
    g.lineCap = 'round'; g.lineJoin = 'round';
    if (guide) {
      g.lineWidth = 3 * scale; g.strokeStyle = col.ghost; g.globalAlpha = 0.6;
      for (const p of refPts) line(g, p);
      const next = refPts[done.length];
      g.globalAlpha = 0.4;
      if (next) { g.strokeStyle = col.accent; line(g, next); }
      g.globalAlpha = 1;
    }
    g.lineWidth = 4 * scale;
    for (const s of done) { g.strokeStyle = s.ok ? col.accent : col.danger; line(g, s.pts); }
    if (current.current) { g.strokeStyle = col.text; line(g, current.current); }
  };
  const line = (g: CanvasRenderingContext2D, pts: Pt[]) => {
    if (!pts.length) return;
    g.beginPath(); g.moveTo(pts[0].x * scale, pts[0].y * scale);
    for (const p of pts.slice(1)) g.lineTo(p.x * scale, p.y * scale);
    g.stroke();
  };
  useEffect(() => redraw(true)); // after every render: re-read the palette, the theme may have changed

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
          const strokeMsg = res.ok ? `Stroke ${i + 1} is correct.` : res.reversed ? `Stroke ${i + 1}: right shape, wrong direction.` : `Stroke ${i + 1} does not match. Watch the animation and try again.`;
          setMsg(strokeMsg);
          if (next.length >= paths.length) {
            setMsg(m === 0 ? 'Perfect! All strokes correct.' : `${res.ok ? '' : strokeMsg + ' '}Finished with ${m} stroke mistake${m > 1 ? 's' : ''}.`);
            onComplete?.(m);
          }
        }} />
      <p className="draw-msg" aria-live="polite">{msg} <span className="muted">({Math.min(done.length, paths.length)} of {paths.length} strokes)</span></p>
      <div className="row">
        <MotionButton type="button" className="btn small" onClick={() => setDone((d) => d.slice(0, -1))} disabled={!done.length}>Undo</MotionButton>
        <MotionButton type="button" className="btn small" onClick={() => { setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }}>Clear</MotionButton>
        <label className="check"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> Show guide</label>
      </div>
    </div>
  );
}
