import { describe, expect, it } from 'vitest';
import { loadCardSet } from './builtInCards';

describe('loadCardSet', () => {
  it('knows the built-in Japanese words and kanji', async () => {
    const ja = await loadCardSet('ja');
    expect(ja.lang).toBe('ja');
    expect(ja.has('v:v5-1')).toBe(true);
    expect(ja.has('k:日')).toBe(true);
  });

  it('knows the built-in Korean words', async () => {
    const ko = await loadCardSet('ko');
    expect(ko.has('v:k1-0')).toBe(true);
  });

  it('rejects well-formed ids that are not in the lists', async () => {
    const [ja, ko] = await Promise.all([loadCardSet('ja'), loadCardSet('ko')]);
    expect(ja.has('v:v9-99999')).toBe(false);
    expect(ja.has('k:鬱')).toBe(false);
    expect(ja.has('v:k1-0')).toBe(false);
    expect(ko.has('v:k9-99999')).toBe(false);
    expect(ko.has('v:v5-1')).toBe(false);
  });
});
