import type { ReactNode } from 'react';

export function Split({ side, children, top = false, className = '' }: { side: ReactNode; children: ReactNode; top?: boolean; className?: string }) {
  return (
    <div className={`split ${className}`}>
      <div className="split-side">{side}</div>
      <div className={`split-main${top ? ' top' : ''}`}>{children}</div>
    </div>
  );
}

export function SideNote({ title, children }: { title: string; children: ReactNode }) {
  return <div className="side-note"><h2>{title}</h2><p>{children}</p></div>;
}
