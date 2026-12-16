import { useEffect, useRef } from 'react';
import { isTauri } from '../lib/env';

/** Subscribes to a Tauri event; the async listen() may resolve after the effect was already cleaned up. */
export function useTauriEvent<T>(name: string, on: (payload: T) => void) {
  const onRef = useRef(on);
  useEffect(() => { onRef.current = on; });
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<T>(name, (e) => onRef.current(e.payload)))
      .then((un) => { if (cancelled) un(); else unlisten = un; })
      .catch((e) => console.error(`Could not listen for ${name}`, e));
    return () => { cancelled = true; unlisten?.(); };
  }, [name]);
}
