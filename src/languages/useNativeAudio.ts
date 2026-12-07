import { useEffect, useState } from 'react';
import type { LangId } from '../lib/types';
import { loadNativeAudio, type NativeIndex } from './index';

const NONE: NativeIndex = {};

/** The active language's native-recording index, or an empty one until it has loaded (see loadNativeAudio). */
export function useNativeAudio(id: LangId): NativeIndex {
  const [loaded, setLoaded] = useState<{ id: LangId; index: NativeIndex } | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadNativeAudio(id).then((index) => { if (!cancelled) setLoaded({ id, index }); }).catch((e) => console.error('Could not load the recording index', e));
    return () => { cancelled = true; };
  }, [id]);
  return loaded?.id === id ? loaded.index : NONE;
}
