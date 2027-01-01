import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { checkStroke, samplePath, type Pt, type StrokeData, type StrokeGrade } from '../lib/strokes';
import { finishMessage, strokeMessage } from '../lib/strokeFeedback';
import { STROKE_SPACE, backingSize, movePoints, segmentStart, toStrokePoint } from '../lib/drawing';
import { watchLook } from '../lib/lookWatch';
import { MotionButton } from './motion';

interface Props { char: string; data: StrokeData; size?: number; onComplete?: (mistakes: number) => void; actions?: ReactNode }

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

/**
 * Re-read the palette when the look may have changed: the OS scheme flips, or the app sets another theme or
 * accent on <html>. A version number that changes then, so the static layer is drawn again.
 */
function usePaletteVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((n) => n + 1);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', bump);
    const stop = watchLook(document.documentElement, bump);
    return () => { mq.removeEventListener('change', bump); stop(); };
  }, []);
  return version;
}

/**
 * Draw a character stroke by stroke; each stroke is checked against the reference data. `size` is the largest size:
 * the canvas shrinks with a small window (.draw-canvas). `actions` sit beside Undo and Clear.
 */
export function DrawingCanvas({ char, data: STROKES, size = 440, onComplete, actions }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState<{ pts: Pt[]; ok: boolean; grade: StrokeGrade }[]>([]);
  const [msg, setMsg] = useState('Draw the first stroke.');
  const [guide, setGuide] = useState(true);
  const [mistakes, setMistakes] = useState(0);
  const current = useRef<Pt[] | null>(null);
  const palette = useRef<Palette | null>(null);
  const ctx = useRef<CanvasRenderingContext2D | null>(null);
  const rect = useRef<DOMRect | null>(null); // the canvas's box, measured once per stroke (no layout read per move)
  const drawn = useRef(0);                    // points of the live stroke already on the canvas
  const frame = useRef(0);
  const paletteVersion = usePaletteVersion();
  const paths = STROKES[char] ?? [];
  const refPts = useMemo(() => paths.map((d) => samplePath(d)), [char]); // eslint-disable-line react-hooks/exhaustive-deps
  const scale = size / STROKE_SPACE;

  // A different character starts a fresh attempt (state adjusted during render, not in an effect).
  const [shownChar, setShownChar] = useState(char);
  if (shownChar !== char) { setShownChar(char); setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }

  // The 2D context is made once. desynchronized lets the browser skip waiting for the compositor, which
  // matters with the GPU off. The backing store follows devicePixelRatio, set once here, and every drawing
  // call after it is in CSS pixels.
  useLayoutEffect(() => {
    const c = ref.current; if (!c) return;
    const px = backingSize(size, window.devicePixelRatio);
    c.width = px; c.height = px;
    const g = ctx.current ?? c.getContext('2d', { desynchronized: true });
    if (!g) return;
    ctx.current = g;
    g.setTransform(px / size, 0, 0, px / size, 0, 0);
  }, [size]);

  const line = (g: CanvasRenderingContext2D, pts: Pt[], from = 0) => {
    if (pts.length <= from) return;
    g.beginPath(); g.moveTo(pts[from].x * scale, pts[from].y * scale);
    for (let i = from + 1; i < pts.length; i++) g.lineTo(pts[i].x * scale, pts[i].y * scale);
    g.stroke();
  };

  // The static layer (grid, guide, finished strokes): redrawn only when one of those changes, never per move.
  useEffect(() => {
    const c = ref.current, g = ctx.current; if (!c || !g) return;
    palette.current = readPalette(c.parentElement ?? c);
    const col = palette.current;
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
    drawn.current = 0;
  }, [done, guide, refPts, size, scale, paletteVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // The live stroke: only the points added since the last frame are drawn, on top of what is there.
  const flush = () => {
    frame.current = 0;
    const g = ctx.current, pts = current.current, col = palette.current;
    if (!g || !pts || !col) return;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 4 * scale; g.strokeStyle = col.text;
    line(g, pts, segmentStart(drawn.current));
    drawn.current = pts.length;
  };
  const schedule = () => { if (!frame.current) frame.current = requestAnimationFrame(flush); };
  const cancelFrame = () => { if (frame.current) cancelAnimationFrame(frame.current); frame.current = 0; };
  useEffect(() => cancelFrame, []);
  // A stroke being drawn when the static layer was redrawn (theme change) was on the canvas that was just cleared:
  // put it back, never lose it. Runs after the static layer's effect above.
  useEffect(() => { if (current.current) { drawn.current = 0; schedule(); } }, [paletteVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Throw the live stroke away and put the static layer back (cancelled gesture, or a stroke too short to count). */
  const abandon = () => { cancelFrame(); current.current = null; drawn.current = 0; setDone((d) => [...d]); };

  const finished = done.length >= paths.length;

  return (
    <div className="draw">
      <canvas ref={ref} width={size} height={size} className="draw-canvas" style={{ width: size, aspectRatio: '1' }}
        aria-label={`Drawing area for ${char}`}
        onPointerDown={(e) => {
          if (finished) return;
          ref.current!.setPointerCapture(e.pointerId);
          rect.current = ref.current!.getBoundingClientRect();
          current.current = [toStrokePoint(rect.current, e.clientX, e.clientY)];
          drawn.current = 0;
        }}
        onPointerMove={(e) => {
          const pts = current.current, r = rect.current;
          if (!pts || !r) return;
          for (const p of movePoints(e.nativeEvent)) pts.push(toStrokePoint(r, p.clientX, p.clientY));
          schedule();
        }}
        onPointerCancel={abandon}
        onPointerUp={() => {
          const pts = current.current; current.current = null; cancelFrame();
          if (!pts || pts.length < 2) { abandon(); return; }
          const i = done.length;
          const res = checkStroke(refPts[i], pts);
          const next = [...done, { pts, ok: res.ok, grade: res.grade }];
          const m = mistakes + (res.ok ? 0 : 1);
          setDone(next); setMistakes(m);
          const strokeMsg = strokeMessage(i, res);
          setMsg(strokeMsg);
          if (next.length >= paths.length) {
            setMsg(finishMessage(next.map((s) => s.grade), m, strokeMsg));
            onComplete?.(m);
          }
        }} />
      <p className="draw-msg" aria-live="polite">{msg} <span className="muted">({Math.min(done.length, paths.length)} of {paths.length} strokes)</span></p>
      <div className="row">
        <MotionButton type="button" className="btn small" onClick={() => setDone((d) => d.slice(0, -1))} disabled={!done.length}>Undo</MotionButton>
        <MotionButton type="button" className="btn small" onClick={() => { setDone([]); setMistakes(0); setMsg('Draw the first stroke.'); }}>Clear</MotionButton>
        <label className="check"><input type="checkbox" checked={guide} onChange={(e) => setGuide(e.target.checked)} /> Show guide</label>
        {actions}
      </div>
    </div>
  );
}
