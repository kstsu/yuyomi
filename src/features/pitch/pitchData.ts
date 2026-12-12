import { useEffect, useState } from 'react';

/** Vocabulary id -> accent kernels (first one is the main one). */
export type PitchMap = Record<string, number[]>;

const isKernels = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length > 0 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 30);

/** Keeps only well-formed entries, so a damaged file can never break the pages that read it. */
export function parsePitchMap(raw: unknown): PitchMap {
  const out: PitchMap = Object.create(null) as PitchMap;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) if (isKernels(v)) out[id] = v;
  return out;
}

let cache: Promise<PitchMap> | null = null;

/** Loads the pitch data once, the first time something needs it (a separate chunk, never at startup). */
export function loadPitch(): Promise<PitchMap> {
  cache ??= import('../../data/ja/pitch.json')
    .then((m) => parsePitchMap(m.default))
    .catch(() => { cache = null; return parsePitchMap(null); });
  return cache;
}

/** The pitch map once loaded; null while loading or when `enabled` is false. */
export function usePitchMap(enabled: boolean): PitchMap | null {
  const [map, setMap] = useState<PitchMap | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void loadPitch().then((m) => { if (live) setMap(m); });
    return () => { live = false; };
  }, [enabled]);
  return enabled ? map : null;
}
