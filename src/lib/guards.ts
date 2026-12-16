/**
 * Tiny runtime checks shared by the main app and the mini window. Keep this file free of imports (types only), so
 * the mini window bundle stays small.
 */
import type { LangId } from './types';

/** A plain object (not null, not an array). */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export const isLang = (v: unknown): v is LangId => v === 'ja' || v === 'ko';

/** Highest voice number and volume (percent) a saved setting may hold; normalizeSettings clamps to these and the mini protocol rejects beyond them. */
export const MAX_VOICE = 9;
export const MAX_VOLUME = 100;
