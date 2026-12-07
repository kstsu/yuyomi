import { describe, expect, it } from 'vitest';
import { LANGUAGES, loadLanguage, loadNativeAudio, loadedLanguage, loadedNativeAudio } from './index';

describe('language registry', () => {
  it('metadata matches the lazily loaded configs', async () => {
    for (const meta of LANGUAGES) {
      const cfg = await loadLanguage(meta.id);
      expect({ id: cfg.id, name: cfg.name, nativeName: cfg.nativeName, available: cfg.available }).toEqual(meta);
    }
  });
  it('returns the same config object on repeated loads', async () => {
    expect(await loadLanguage('ja')).toBe(await loadLanguage('ja'));
  });
  it('keeps only the most recently loaded language', async () => {
    await loadLanguage('ja');
    expect(loadedLanguage()).toBe('ja');
    await loadLanguage('ko');
    expect(loadedLanguage()).toBe('ko');
  });
  it('loads the recording index only when asked, and holds one language at a time', async () => {
    const ja = await loadNativeAudio('ja');
    expect(Object.keys(ja).length).toBeGreaterThan(0);
    expect(loadedNativeAudio()).toBe('ja');
    expect(await loadNativeAudio('ja')).toBe(ja);
    await loadNativeAudio('ko');
    expect(loadedNativeAudio()).toBe('ko');
  });
});
