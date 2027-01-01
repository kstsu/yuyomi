import { describe, expect, it } from 'vitest';
import { engineState } from './usePronunciationCheck';

const status = (over: Partial<{ supported: boolean; binary: boolean; model: boolean }>) =>
  ({ supported: true, binary: true, model: true, model_name: 'base', dir: 'C:/x', ...over });

describe('speech engine state', () => {
  it('is "web" outside the desktop app', () => {
    expect(engineState(false, status({}))).toBe('web');
  });
  it('is checking until the status arrives, or failed if it cannot be read', () => {
    expect(engineState(true, null)).toBe('checking');
    expect(engineState(true, null, true)).toBe('failed');
  });
  it('is ready only with both the engine and the model', () => {
    expect(engineState(true, status({}))).toBe('ready');
    expect(engineState(true, status({ model: false }))).toBe('missing');
    expect(engineState(true, status({ binary: false }))).toBe('missing');
  });
  it('is unsupported where there is no speech engine', () => {
    expect(engineState(true, status({ supported: false }))).toBe('unsupported');
  });
});
