import type { ReactNode } from 'react';

/**
 * A study page in two halves: what you are learning on the left, what you do with it on the right. Each half scrolls
 * on its own, and the left one is tinted up to the top of the window (styles.css, .window:has(.split)).
 * `top` starts the right half at the top instead of centering it, for pages with tabs or a long list.
 */
export function Split({ side, children, top = false, className = '' }: { side: ReactNode; children: ReactNode; top?: boolean; className?: string }) {
  return (
    <div className={`split ${className}`}>
      <div className="split-side">{side}</div>
      <div className={`split-main${top ? ' top' : ''}`}>{children}</div>
    </div>
  );
}

/** A short title and line for the left half, when there is no letter or word to show there yet. */
export function SideNote({ title, children }: { title: string; children: ReactNode }) {
  return <div className="side-note"><h2>{title}</h2><p>{children}</p></div>;
}
