import { useCallback, useEffect, useRef, useState } from 'react';
import { accentVars } from '../lib/color';
import { isFindKey } from '../lib/findKey';
import type { Requester } from '../lib/miniProtocol';
import { X } from '../components/icons';
import { IconButton } from '../components/motion';
import { connectToMain, miniClose, miniInit, miniReady, onRefresh, type Appearance, type MiniMode } from './native';
import { QuickReview } from './QuickReview';
import { LookupView } from './LookupView';

/** Closes itself after this long without a key press or click (it may sit behind other windows). */
const IDLE_CLOSE_MS = 3 * 60_000;

function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  if (a.theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = a.theme;
  if (a.accent) for (const [k, v] of Object.entries(accentVars(a.accent))) root.style.setProperty(k, v);
}

/** One connection to the main window for the window's lifetime (it is destroyed after use). */
let connection: Promise<Requester> | null = null;
const connect = () => (connection ??= connectToMain().catch((e) => { connection = null; throw e; }));

export function MiniApp() {
  const [mode, setMode] = useState<MiniMode | null>(null);
  const [generation, setGeneration] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const shown = useRef(false);

  const latest = useRef(0); // number of the newest load: an older one that finishes later is ignored

  const load = useCallback(() => {
    const mine = ++latest.current;
    miniInit()
      .then(({ mode: m, appearance }) => {
        if (mine !== latest.current) return;
        applyAppearance(appearance);
        if (!m) { setFailed('yuyomi sent a request this window does not understand. Press the shortcut again.'); return; }
        setFailed(null);
        setMode(m);
        setGeneration((n) => n + 1);
      })
      .catch((e: unknown) => { if (mine === latest.current) setFailed(String((e as Error)?.message ?? e)); });
  }, []);

  useEffect(() => {
    load();
    const stop = onRefresh(load);
    const loads = latest;
    return () => { loads.current++; stop(); };
  }, [load]);

  // Ask Rust to show the window once the first content has painted (it starts hidden: no blank flash).
  useEffect(() => {
    if ((!mode && !failed) || shown.current) return;
    shown.current = true;
    requestAnimationFrame(() => requestAnimationFrame(miniReady));
  }, [mode, failed]);

  // Esc closes; any input keeps the idle timer from closing the window.
  // Ctrl+F does nothing here, but is claimed so WebView2's own find bar never opens.
  useEffect(() => {
    let timer = window.setTimeout(miniClose, IDLE_CLOSE_MS);
    const bump = () => { window.clearTimeout(timer); timer = window.setTimeout(miniClose, IDLE_CLOSE_MS); };
    const onKey = (e: KeyboardEvent) => {
      bump();
      if (e.key === 'Escape') { e.preventDefault(); miniClose(); }
      else if (isFindKey(e)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', bump);
    return () => { window.clearTimeout(timer); window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', bump); };
  }, []);

  const title = !mode ? 'yuyomi' : mode.mode === 'review' ? 'Quick review' : 'Look up';
  return (
    <div className="mini">
      <header className="mini-bar" data-tauri-drag-region>
        <span className="mini-title" data-tauri-drag-region>{title}</span>
        <IconButton className="icon-btn" onClick={miniClose} aria-label="Close" title="Close (Esc)"><X /></IconButton>
      </header>
      {failed ? (
        <div className="mini-body mini-center"><p className="mini-problem" role="alert">This window could not start: {failed}</p></div>
      ) : !mode ? (
        <div className="mini-body" />
      ) : mode.mode === 'review' ? (
        <QuickReview key={generation} connect={connect} />
      ) : (
        <LookupView key={generation} mode={mode} connect={connect} />
      )}
    </div>
  );
}
