import type { Kanji } from '../../lib/types';

/** The kana reading to speak / compare for a kanji (first kun word, else first on). No data imports, so the mini window can use it. */
export function kanjiSpeakReading(k: Pick<Kanji, 'k' | 'on' | 'kun'>): string {
  const kun = k.kun.find((r) => !r.startsWith('-') && !r.endsWith('-'));
  return (kun ?? k.on[0] ?? k.k).replace('.', '').replace(/-/g, '');
}
