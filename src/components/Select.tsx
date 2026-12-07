import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CaretDown, Check } from './icons';
import { m } from 'motion/react';
import { AnimatePresence } from './motion';

/**
 * The app's dropdown. It replaces the native <select>, whose list is drawn by the operating system and cannot
 * follow the sumi-ink theme. Follows the WAI-ARIA "select-only combobox" pattern: the trigger is a button with
 * role="combobox" that keeps focus; the list is a role="listbox" whose active option is named by
 * aria-activedescendant.
 *
 * The list is portalled out of its parent so no overflow can clip it: into <body>, or into the open dialog when
 * the trigger is inside one (an aria-modal dialog treats everything outside itself as unreachable).
 */

export type SelectOption<T extends string | number> = { value: T; label: string; disabled?: boolean };

type Props<T extends string | number> = {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  id?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
  disabled?: boolean;
  className?: string;
};

type Placement = {
  container: HTMLElement;
  left: number;
  minWidth: number;
  maxHeight: number;
  above: boolean;
  /** Offset from the top (list below the trigger) or from the bottom (list above it) of the positioning frame. */
  edge: number;
};

const GAP = 4;
const VIEWPORT_EDGE = 8;
const ITEM_HEIGHT = 34;
const LIST_PADDING = 8;
const MAX_LIST_HEIGHT = 280;
const TYPE_AHEAD_MS = 700;

const LIST_ENTER = { duration: 0.16, ease: [0.16, 1, 0.3, 1] } as const;
const LIST_EXIT = { duration: 0.08 } as const;

/** The box that `position: fixed` offsets are measured from: the viewport, unless a transformed ancestor is the containing block. */
function frameOf(container: HTMLElement) {
  const transformed = container !== document.body && !['', 'none'].includes(getComputedStyle(container).transform);
  if (!transformed) return { left: 0, top: 0, bottom: window.innerHeight };
  const r = container.getBoundingClientRect();
  const left = r.left + container.clientLeft - container.scrollLeft;
  const top = r.top + container.clientTop - container.scrollTop;
  return { left, top, bottom: top + container.clientHeight };
}

function isTypeable(e: KeyboardEvent) {
  return e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
}

export function Select<T extends string | number>({
  value, onChange, options, id, 'aria-labelledby': labelledBy, 'aria-label': label, disabled, className,
}: Props<T>) {
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const listId = `${autoId}-list`;
  const optionId = (i: number) => `${autoId}-opt-${i}`;

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<Placement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: '', timer: 0 });

  const selected = options.findIndex((o) => o.value === value);
  const enabled = (i: number) => i >= 0 && i < options.length && !options[i]?.disabled;
  const firstEnabled = () => options.findIndex((o) => !o.disabled);
  const lastEnabled = () => { for (let i = options.length - 1; i >= 0; i--) if (enabled(i)) return i; return -1; };
  const stepFrom = (from: number, dir: 1 | -1, by = 1) => {
    let i = from, moved = 0;
    for (let k = from + dir; k >= 0 && k < options.length && moved < by; k += dir) if (enabled(k)) { i = k; moved++; }
    return i;
  };

  const measure = useCallback((): Placement | null => {
    const el = trigger.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const container = el.closest<HTMLElement>('[role="dialog"]') ?? document.body;
    const frame = frameOf(container);
    const below = window.innerHeight - r.bottom - GAP - VIEWPORT_EDGE;
    const over = r.top - GAP - VIEWPORT_EDGE;
    const wanted = Math.min(options.length * ITEM_HEIGHT + LIST_PADDING, MAX_LIST_HEIGHT);
    const above = below < wanted && over > below;
    const room = above ? over : below;
    return {
      container, above, left: r.left - frame.left, minWidth: r.width,
      maxHeight: Math.max(ITEM_HEIGHT * 2, Math.min(MAX_LIST_HEIGHT, room)),
      edge: above ? frame.bottom - (r.top - GAP) : r.bottom + GAP - frame.top,
    };
  }, [options.length]);

  const resetTyping = () => { window.clearTimeout(typed.current.timer); typed.current.text = ''; };
  const openList = (index: number) => {
    setPlace(measure());
    setActive(index);
    setOpen(true);
  };
  const close = () => { resetTyping(); setOpen(false); };

  const commit = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    if (o.value !== value) onChange(o.value);
    close();
    trigger.current?.focus();
  };

  // Click outside closes; the list follows the trigger when the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target instanceof Node ? e.target : null;
      if (t && (trigger.current?.contains(t) || list.current?.contains(t))) return;
      setOpen(false);
    };
    const reposition = (e: Event) => {
      if (e.target instanceof Node && list.current?.contains(e.target)) return;
      setPlace(measure());
    };
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open, measure]);

  useEffect(() => {
    if (open && active >= 0) document.getElementById(`${autoId}-opt-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, autoId]);

  useEffect(() => { const t = typed.current; return () => window.clearTimeout(t.timer); }, []);

  /** Type-ahead: the typed letters pick the next option starting with them; the same letter repeated cycles. */
  const typeAhead = (char: string, from: number) => {
    const t = typed.current;
    window.clearTimeout(t.timer);
    t.text += char.toLowerCase();
    t.timer = window.setTimeout(() => { t.text = ''; }, TYPE_AHEAD_MS);
    const repeated = [...t.text].every((c) => c === t.text[0]);
    const needle = repeated ? t.text[0] : t.text;
    const start = repeated ? from + 1 : Math.max(from, 0);
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (enabled(i) && options[i]!.label.toLowerCase().startsWith(needle)) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    const handled = () => { e.preventDefault(); e.stopPropagation(); };
    const start = selected >= 0 && enabled(selected) ? selected : firstEnabled();

    if (!open) {
      if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp') { handled(); openList(start); }
      else if (k === 'Home') { handled(); openList(firstEnabled()); }
      else if (k === 'End') { handled(); openList(lastEnabled()); }
      else if (isTypeable(e)) { handled(); const i = typeAhead(k, selected); openList(i >= 0 ? i : start); }
      return;
    }

    if (k === 'Tab') { if (enabled(active)) commit(active); else close(); return; } // focus moves on by itself
    handled(); // nothing typed in an open list reaches the page's shortcuts
    if (k === 'Escape') { close(); trigger.current?.focus(); }
    else if (k === 'ArrowDown') setActive(stepFrom(active, 1));
    else if (k === 'ArrowUp') setActive(stepFrom(active, -1));
    else if (k === 'PageDown') setActive(stepFrom(active, 1, 8));
    else if (k === 'PageUp') setActive(stepFrom(active, -1, 8));
    else if (k === 'Home') setActive(firstEnabled());
    else if (k === 'End') setActive(lastEnabled());
    else if (k === 'Enter' || (k === ' ' && !typed.current.text)) commit(active);
    else if (isTypeable(e)) { const i = typeAhead(k, active); if (i >= 0) setActive(i); }
  };

  const shown = options[selected]?.label ?? '';

  return (
    <>
      <button ref={trigger} id={triggerId} type="button" role="combobox"
        className={`select-trigger${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} disabled={disabled}
        onClick={() => (open ? close() : openList(selected >= 0 ? selected : firstEnabled()))}
        onKeyDown={onKeyDown}
        // A held Space would otherwise "click" the button on release, right after the list opened or closed.
        onKeyUp={(e) => { if (e.key === ' ') e.preventDefault(); }}
        onBlur={close}>
        {/* Every label is stacked invisibly so the trigger is as wide as the longest option and never resizes. */}
        <span className="select-value">
          <span className="select-current">{shown}</span>
          {options.map((o) => <span key={o.value} className="select-sizer" aria-hidden="true">{o.label}</span>)}
        </span>
        <m.span className="select-caret" aria-hidden="true" initial={false} animate={{ rotate: open ? 180 : 0 }}>
          <CaretDown size={14} />
        </m.span>
      </button>
      {place && createPortal(
        <AnimatePresence>
          {open && (
            <div className="select-pos"
              style={{ left: place.left, minWidth: place.minWidth, ...(place.above ? { bottom: place.edge } : { top: place.edge }) }}>
              <m.div ref={list} id={listId} role="listbox" className="select-list" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label}
                style={{ maxHeight: place.maxHeight }}
                initial={{ opacity: 0, y: place.above ? 4 : -4 }} animate={{ opacity: 1, y: 0, transition: LIST_ENTER }}
                exit={{ opacity: 0, transition: LIST_EXIT }}
                // The trigger keeps focus: pressing in the list must not blur it.
                onMouseDown={(e) => e.preventDefault()}>
                {options.map((o, i) => (
                  <div key={o.value} id={optionId(i)} role="option" aria-selected={i === selected} aria-disabled={o.disabled || undefined}
                    className={`select-option${i === active ? ' is-active' : ''}${i === selected ? ' is-selected' : ''}`}
                    onMouseMove={() => { if (enabled(i) && i !== active) setActive(i); }}
                    onClick={() => commit(i)}>
                    <span className="select-option-label">{o.label}</span>
                    <span className="select-check" aria-hidden="true">{i === selected && <Check size={14} />}</span>
                  </div>
                ))}
              </m.div>
            </div>
          )}
        </AnimatePresence>,
        place.container,
      )}
    </>
  );
}
