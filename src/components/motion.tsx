import { useState, type ReactNode } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, m, type HTMLMotionProps, type Transition } from 'motion/react';

/**
 * All UI movement lives here, in React, using Motion. CSS fades colours (background, border, shadow) and slides the tint of split pages.
 * Motion is told to ignore the operating system's reduced-motion setting, so animations are always on.
 */

/** Shared spring: quick, slightly bouncy, settles without wobble. */
export const SPRING: Transition = { type: 'spring', stiffness: 460, damping: 27, mass: 0.9 };
const PRESS: Transition = { type: 'spring', stiffness: 700, damping: 30 };
const RISE: Transition = { duration: 0.22, ease: [0.16, 1, 0.3, 1] };

const loadFeatures = () => import('./motionFeatures').then((mod) => mod.default);

/** App root: loads Motion's DOM features lazily (strict: only `m.*` components allowed) and never follows the OS setting. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="never" transition={SPRING}>
      <LazyMotion features={loadFeatures} strict>{children}</LazyMotion>
    </MotionConfig>
  );
}

type Kind = 'btn' | 'icon' | 'tile' | 'nav' | 'tab';
type Preset = { hover?: Record<string, number>; tap: Record<string, number> };
const PRESETS: Record<Kind, Preset> = {
  btn: { hover: { y: -1 }, tap: { scale: 0.97, y: 1 } },
  icon: { hover: { scale: 1.06 }, tap: { scale: 0.92 } },
  tile: { hover: { y: -2 }, tap: { scale: 0.96 } },
  nav: { hover: { x: 2 }, tap: { scale: 0.97 } },
  tab: { tap: { scale: 0.97 } },
};

/** Picks the motion style from the element's CSS class so existing markup keeps working. */
function kindOf(className: string | undefined): Kind {
  const c = ` ${className ?? ''} `;
  if (/ icon-btn /.test(c)) return 'icon';
  if (/ (kana-cell|kanji-cell|mcell|lesson-item) /.test(c)) return 'tile';
  if (/ nav-item /.test(c)) return 'nav';
  if (/ (tab|chip) /.test(c)) return 'tab';
  return 'btn';
}

/**
 * Every clickable control. Lifts on hover, squeezes on press and springs back.
 * Disabled controls do not move. Pass `kind` to override the style derived from className.
 */
export function MotionButton({ kind, disabled, className, ...rest }: HTMLMotionProps<'button'> & { kind?: Kind }) {
  const p = PRESETS[kind ?? kindOf(className)];
  return (
    <m.button
      className={className}
      disabled={disabled}
      whileHover={disabled ? undefined : p.hover}
      whileTap={disabled ? undefined : { ...p.tap, transition: PRESS }}
      {...rest}
    />
  );
}

/** Explicit variants for callers that prefer a named component. */
export const IconButton = (props: HTMLMotionProps<'button'>) => <MotionButton kind="icon" {...props} />;
export const MotionTile = (props: HTMLMotionProps<'button'>) => <MotionButton kind="tile" {...props} />;
export const NavButton = (props: HTMLMotionProps<'button'>) => <MotionButton kind="nav" {...props} />;

/** The line under the chosen word of a row; it glides to the next one chosen. `row` names the row. */
export const ChosenLine = ({ row }: { row: string }) => <m.span layoutId={`${row}-line`} className="chosen-line" aria-hidden="true" transition={SPRING} />;

/** One word of an in-page tab row. Pass the aria state (aria-selected or aria-pressed) that fits the row. */
export function TabItem({ row, active, children, ...rest }: HTMLMotionProps<'button'> & { row: string; active: boolean; children: ReactNode }) {
  return <MotionButton type="button" className={active ? 'tab active' : 'tab'} {...rest}>{children}{active && <ChosenLine row={row} />}</MotionButton>;
}

const rise = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: RISE },
  exit: { opacity: 0, transition: { duration: 0.1 } },
};

/** Rises and fades in on mount. Wrap in `AnimatePresence` for a quick fade out. */
export function Reveal(props: HTMLMotionProps<'div'>) {
  return <m.div {...rise} {...props} />;
}
export function RevealText(props: HTMLMotionProps<'p'>) {
  return <m.p {...rise} {...props} />;
}

export { AnimatePresence };

/** Loading placeholder bar that gently pulses. */
export function Skel({ className = '', style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <m.span className={`skel ${className}`} style={style}
      animate={{ opacity: [1, 0.55, 1] }} transition={{ duration: 1.6, ease: 'easeInOut', repeat: Infinity }} />
  );
}

/** Blinks its content, e.g. the icon of an active recording button. */
export function Blink({ children }: { children: ReactNode }) {
  return (
    <m.span style={{ display: 'inline-flex' }} animate={{ opacity: [1, 0.35, 1] }}
      transition={{ duration: 1.2, ease: 'easeInOut', repeat: Infinity }}>{children}</m.span>
  );
}

/** Progress fill that eases to its value with transform only. */
export function BarFill({ pct }: { pct: number }) {
  return <m.div initial={false} animate={{ scaleX: pct / 100 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} />;
}

/** A `<details>` whose caret rotates with Motion. */
export function Disclosure({ summary, caret, children, defaultOpen = false, className }: {
  summary: ReactNode; caret: ReactNode; children: ReactNode; defaultOpen?: boolean; className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className={className} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{summary}<m.span className="caret" animate={{ rotate: open ? 180 : 0 }} transition={SPRING}>{caret}</m.span></summary>
      {children}
    </details>
  );
}

/** Page switch: the old page fades out quickly, the new one fades in and slides up. Keyed by page id. */
export function PageTransition({ id, children }: { id: string; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={id}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } }}
        exit={{ opacity: 0, y: -6, transition: { duration: 0.12, ease: 'easeIn' } }}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}

/** The menu: slides in a little from the left edge it sits on. Wrap in AnimatePresence. */
export function MenuPanel(props: HTMLMotionProps<'nav'>) {
  return (
    <m.nav initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }} {...props} />
  );
}

/** One entry of the menu: entries arrive one after the other (`index`), quickly enough to never be waited for. */
export function MenuItem({ index, ...rest }: HTMLMotionProps<'li'> & { index: number }) {
  return <m.li initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0, transition: { duration: 0.2, delay: index * 0.022, ease: [0.16, 1, 0.3, 1] } }} {...rest} />;
}

/** A small floating panel (the language list) that fades and drops in. Wrap in AnimatePresence. */
export function Pop(props: HTMLMotionProps<'div'>) {
  return (
    <m.div initial={{ opacity: 0, scale: 0.97, x: 6 }} animate={{ opacity: 1, scale: 1, x: 0, transition: { duration: 0.16, ease: [0.16, 1, 0.3, 1] } }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.08 } }} {...props} />
  );
}

/** A modal: the backdrop fades in and the panel settles from slightly smaller (200ms, ease-out). */
export function ModalBackdrop(props: HTMLMotionProps<'div'>) {
  return <m.div initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2 } }} {...props} />;
}
export function ModalPanel(props: HTMLMotionProps<'div'>) {
  return <m.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } }} {...props} />;
}
