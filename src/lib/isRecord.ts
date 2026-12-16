/** A plain object (not null, not an array). Kept in its own tiny file so the mini window can import it cheaply. */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
