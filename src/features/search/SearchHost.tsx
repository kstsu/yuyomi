import { lazy, Suspense, useState, type ComponentType } from 'react';
import { ErrorBoundary } from '../../components/ErrorBoundary';

export interface SearchModule { SearchOverlay: ComponentType<{ onClose: () => void }> }

const loadSearch = () => import('./SearchOverlay');

/**
 * Search (Ctrl+F) loads the first time it is opened. `lazy` remembers a failed import for good, so after a failure
 * the next open gets a fresh one and tries the load again; `onFailed` tells the user.
 */
export function SearchHost({ open, onClose, onFailed, load = loadSearch }: { open: boolean; onClose: () => void; onFailed: () => void; load?: () => Promise<SearchModule> }) {
  const make = () => lazy(() => load().then((m) => ({ default: m.SearchOverlay })));
  const [Overlay, setOverlay] = useState(make);
  if (!open) return null;
  const failed = () => { setOverlay(make); onClose(); onFailed(); };
  return <ErrorBoundary onError={failed}><Suspense fallback={null}><Overlay onClose={onClose} /></Suspense></ErrorBoundary>;
}
