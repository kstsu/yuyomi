import { useEffect } from 'react';

/** True for Ctrl+F on its own (not Alt, Shift or Meta with it). */
export function isFindKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>): boolean {
  return e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'f';
}

/**
 * Ctrl+F opens search. The key is always claimed (preventDefault), even while search cannot open yet, so
 * WebView2's own find-in-page bar never appears over the app.
 */
export function useFindShortcut(open: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isFindKey(e)) return;
      e.preventDefault();
      if (!e.repeat) open();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
}
