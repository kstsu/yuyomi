import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { m } from 'motion/react';
import { X } from '../../components/icons';
import { MotionButton } from '../../components/motion';

/**
 * A small non-modal dialog anchored to a word in the story. It is portalled into <body> so no transformed or
 * clipping ancestor can trap it, and sits on the --z-popup layer (above page content, below nothing it opens from).
 *
 * Keyboard: it takes focus when it opens, Tab and Shift+Tab cycle through its controls, Esc closes it and puts focus
 * back on the word. A click outside closes it too.
 */

const GAP = 6;
const EDGE = 8;
const ENTER = { duration: 0.16, ease: [0.16, 1, 0.3, 1] } as const;

interface Place { left: number; top: number; above: boolean; offscreen: boolean }

/**
 * Below the word, or above it when there is more room there. Kept inside the page's content area (the <main> the
 * word is in), so it never covers the title bar or the section rail.
 */
function placeNear(anchor: HTMLElement, panel: HTMLElement): Place {
  const r = anchor.getBoundingClientRect();
  const frame = anchor.closest('main')?.getBoundingClientRect() ?? { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
  const w = panel.offsetWidth, h = panel.offsetHeight;
  const roomBelow = frame.bottom - r.bottom - GAP - EDGE;
  const roomAbove = r.top - frame.top - GAP - EDGE;
  const above = roomBelow < h && roomAbove > roomBelow;
  const left = Math.min(Math.max(frame.left + EDGE, r.left + r.width / 2 - w / 2), Math.max(frame.left + EDGE, frame.right - w - EDGE));
  const top = above ? Math.max(frame.top + EDGE, r.top - GAP - h) : r.bottom + GAP;
  return { left, top, above, offscreen: r.bottom < frame.top || r.top > frame.bottom };
}

const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function WordPopover({ anchor, heading, onClose, children }: {
  anchor: HTMLElement;
  /** The word as the dialog's visible title (also its accessible name). */
  heading: ReactNode;
  onClose: (returnFocus: boolean) => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const titleId = useId();

  // Measure after the first (invisible) render, then follow the word when the page scrolls or the window resizes.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el) return;
    // A word scrolled out of sight takes its popover with it.
    const update = () => { const p = placeNear(anchor, el); if (p.offscreen) onClose(false); else setPlace((old) => (old && old.left === p.left && old.top === p.top && old.above === p.above ? old : p)); };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    // The panel grows or shrinks when its content changes (a slower lookup, a longer meaning): place it again.
    const sizeWatch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    sizeWatch?.observe(el);
    return () => { sizeWatch?.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [anchor, onClose]);

  useEffect(() => {
    panel.current?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Node ? e.target : null;
      if (t && (panel.current?.contains(t) || anchor.contains(t))) return;
      onClose(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [anchor, onClose]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
      return;
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0]!, last = items[items.length - 1]!;
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };

  return createPortal(
    <m.div ref={panel} role="dialog" aria-labelledby={titleId} tabIndex={-1} className="word-pop"
      style={{ left: place?.left ?? 0, top: place?.top ?? 0, visibility: place ? 'visible' : 'hidden' }}
      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0, transition: ENTER }}
      onKeyDown={onKeyDown}>
      <div className="word-pop-head">
        <div id={titleId} className="word-pop-title">{heading}</div>
        <MotionButton type="button" className="icon-btn" aria-label="Close" title="Close (Esc)" onClick={() => onClose(true)}><X /></MotionButton>
      </div>
      {children}
    </m.div>,
    document.body,
  );
}
