import { useEffect, useState, type ReactNode } from 'react';
import { CopySimple, Minus, Square, X } from './icons';
import { Cat } from './Cat';
import { isTauri } from '../lib/env';
import { OS } from '../lib/platform';

type Win = Awaited<ReturnType<typeof loadWindow>>;
const loadWindow = () => import('@tauri-apps/api/window').then((m) => m.getCurrentWindow());

/** Runs a window action in the desktop app; does nothing in a plain browser (dev preview). */
function withWindow(fn: (w: Win) => Promise<unknown>) {
  if (!isTauri()) return;
  loadWindow().then(fn).catch((e) => console.error('Window action failed', e));
}

export function TitleBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={`titlebar ${OS === 'mac' ? 'mac' : ''}`} data-tauri-drag-region>
      <span className="titlebar-title" data-tauri-drag-region><Cat />{title}</span>
      {children}
      {OS !== 'mac' && <WindowButtons />}
    </header>
  );
}

/** A Mac draws its own buttons, on the left. */
function WindowButtons() {
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    loadWindow().then(async (w) => {
      const sync = () => w.isMaximized().then((m) => { if (!cancelled) setMaximized(m); });
      await sync();
      const un = await w.onResized(() => void sync());
      if (cancelled) un(); else unlisten = un;
    }).catch((e) => console.error('Could not watch the window size', e));
    return () => { cancelled = true; unlisten?.(); };
  }, []);

  return (
    <div className="titlebar-controls">
      <button type="button" className="tb-btn" aria-label="Minimize" title="Minimize" onClick={() => withWindow((w) => w.minimize())}><Minus /></button>
      <button type="button" className="tb-btn" aria-label={maximized ? 'Restore' : 'Maximize'} title={maximized ? 'Restore' : 'Maximize'}
        onClick={() => withWindow((w) => w.toggleMaximize())}>{maximized ? <CopySimple /> : <Square />}</button>
      <button type="button" className="tb-btn close" aria-label="Close" title="Close" onClick={() => withWindow((w) => w.close())}><X /></button>
    </div>
  );
}
