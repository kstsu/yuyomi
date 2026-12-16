import { useEffect } from 'react';
import { isFindKey } from '../../lib/findKey';

/**
 * Ctrl+F opens search. The key is always claimed (preventDefault), even while search cannot open yet, so
 * WebView2's own find-in-page bar never appears over the app. It does not open over another dialog (such as
 * the year poster), which would leave two focus traps and two Escape handlers.
 */
export function useFindShortcut(open: () => void): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isFindKey(e)) return;
      e.preventDefault();
      if (!e.repeat && !document.querySelector('[role="dialog"][aria-modal="true"]')) open();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
}
