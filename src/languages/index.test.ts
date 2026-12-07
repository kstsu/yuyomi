import { describe, expect, it } from 'vitest';
import { LANGUAGES, loadLanguage } from './index';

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
});
