/** Pitch accent logic: mora splitting and the kernel to high/low pattern. Pure, no UI. */

export type PitchKind = 'heiban' | 'atamadaka' | 'nakadaka' | 'odaka';

export interface PitchPattern {
  morae: string[];
  /** true = high, one entry per mora. */
  high: boolean[];
  kernel: number;
  kind: PitchKind;
}

// Small kana that join the kana before them (ゃゅょ, small vowels for foreign sounds, ゎ).
const JOINERS = new Set('ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ');
const KANA_ONLY = /^[ぁ-ゖァ-ヺーー]+$/;

/** Splits a kana reading into morae: ゃゅょ join the previous kana; っ, ん and ー each count as one. */
export function splitMorae(reading: string): string[] {
  const out: string[] = [];
  for (const ch of reading) {
    if (JOINERS.has(ch) && out.length > 0) out[out.length - 1] += ch;
    else out.push(ch);
  }
  return out;
}

/**
 * The kana of a vocabulary reading, without notes like "(する)" or spaces; null if anything else is left.
 * With several readings ("いく; ゆく") the first one is used: it is the one the list shows and the accent is built for.
 */
export function cleanReading(reading: string): string | null {
  const s = reading.split(';')[0].replace(/[(（][^)）]*[)）]/g, '').replace(/\s+/g, '');
  return KANA_ONLY.test(s) ? s : null;
}

export function kindOf(kernel: number, moraCount: number): PitchKind {
  if (kernel === 0) return 'heiban';
  if (kernel === 1) return 'atamadaka';
  return kernel === moraCount ? 'odaka' : 'nakadaka';
}

/**
 * High/low pattern for an accent kernel (the mora after which the pitch drops; 0 = never drops).
 * Returns null when the kernel does not fit the reading.
 */
export function pitchPattern(reading: string, kernel: number): PitchPattern | null {
  const clean = cleanReading(reading);
  if (!clean || !Number.isInteger(kernel) || kernel < 0) return null;
  const morae = splitMorae(clean);
  if (kernel > morae.length) return null;
  // Japanese pitch starts low and rises after the first mora, unless the accent is on the first mora.
  const high = morae.map((_, i) => (kernel === 1 ? i === 0 : i >= 1 && (kernel === 0 || i < kernel)));
  return { morae, high, kernel, kind: kindOf(kernel, morae.length) };
}

const KIND_LABEL: Record<PitchKind, string> = {
  heiban: 'heiban', atamadaka: 'atamadaka', nakadaka: 'nakadaka', odaka: 'odaka',
};

/** A plain sentence that says what the line shows, for screen readers and tooltips. */
export function describePitch(p: PitchPattern, others: readonly number[] = []): string {
  const ord = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
  const nth = (n: number) => ord[n - 1] ?? `${n}th`;
  let text: string;
  if (p.kind === 'heiban') text = 'Pitch: low on the first mora, then high, with no drop';
  else if (p.kind === 'atamadaka') text = 'Pitch: high on the first mora, then low';
  else if (p.kind === 'odaka') text = `Pitch: low on the first mora, then high until the end, and a particle after it is low`;
  else text = `Pitch: low on the first mora, high up to the ${nth(p.kernel)} mora, then low`;
  text += ` (${KIND_LABEL[p.kind]})`;
  if (others.length > 0) text += `. Also pronounced with the drop after mora ${others.join(' or ')}`;
  return text;
}
