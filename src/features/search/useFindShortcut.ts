import { useEffect } from 'react';
import { isFindKey } from '../../lib/findKey';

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
