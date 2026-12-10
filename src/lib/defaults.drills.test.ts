import { describe, expect, it } from 'vitest';
import { defaultState, normalizeState } from './defaults';

describe('typing converter setting', () => {
  it('is on by default', () => {
    expect(defaultState().settings.typingConverter).toBe(true);
  });

  it('is on for old saves that do not have it', () => {
    const old = { version: 2, settings: { language: 'ko' }, progress: {} };
    expect(normalizeState(old).settings.typingConverter).toBe(true);
  });

  it('keeps a saved choice', () => {
    const saved = { version: 2, settings: { typingConverter: false }, progress: {} };
    expect(normalizeState(saved).settings.typingConverter).toBe(false);
  });

  it('falls back to on when the saved value is damaged', () => {
    const damaged = { version: 2, settings: { typingConverter: 'no' }, progress: {} };
    expect(normalizeState(damaged).settings.typingConverter).toBe(true);
  });
});
