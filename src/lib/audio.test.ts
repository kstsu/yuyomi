import { describe, it, expect } from 'vitest';
import { chooseSource } from './audio';

describe('audio source priority', () => {
  const base = { setting: 'auto' as const, hasNative: true, engineInstalled: true, systemVoice: true };
  it('prefers native, then engine, then system', () => {
    expect(chooseSource(base)).toEqual(['native', 'engine', 'system']);
  });
  it('falls back to the engine when there is no recording', () => {
    expect(chooseSource({ ...base, hasNative: false })).toEqual(['engine', 'system']);
  });
  it('uses OS voices only when the engine is missing', () => {
    expect(chooseSource({ ...base, hasNative: false, engineInstalled: false })).toEqual(['system']);
  });
  it('reports none when nothing is available', () => {
    expect(chooseSource({ setting: 'auto', hasNative: false, engineInstalled: false, systemVoice: false })).toEqual(['none']);
  });
  it('respects the engine-only and system-only settings', () => {
    expect(chooseSource({ ...base, setting: 'engine' })).toEqual(['engine', 'system']);
    expect(chooseSource({ ...base, setting: 'system' })).toEqual(['system']);
  });
});
