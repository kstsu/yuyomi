import { describe, expect, it } from 'vitest';
import { SOUND_NAMES, playSound, renderSound, setSoundConfig, soundConfig, type Ctx } from './sounds';

/** A stand-in AudioContext that records what the recipes schedule. */
function fakeContext() {
  const peaks: number[] = [];
  const stops: number[] = [];
  let sources = 0;
  const param = () => {
    const p = {
      value: 0,
      setValueAtTime: (v: number) => { peaks.push(v); return p; },
      linearRampToValueAtTime: (v: number) => { peaks.push(v); return p; },
      exponentialRampToValueAtTime: (v: number) => { if (v <= 0) throw new Error('exponential ramp to 0'); return p; },
    };
    return p;
  };
  const node = () => ({ connect: <T>(n: T) => n, disconnect: () => undefined });
  const ctx = {
    currentTime: 10,
    sampleRate: 8000,
    createGain: () => ({ ...node(), gain: param() }),
    createOscillator: () => { sources++; return { ...node(), type: 'sine', frequency: param(), start: () => undefined, stop: (t: number) => stops.push(t) }; },
    createBiquadFilter: () => ({ ...node(), type: 'lowpass', Q: param(), frequency: param() }),
    createBuffer: (_ch: number, len: number) => { const d = new Float32Array(len); return { getChannelData: () => d }; },
    createBufferSource: () => { sources++; return { ...node(), buffer: null, start: () => undefined, stop: (t: number) => stops.push(t) }; },
  };
  return { ctx: ctx as unknown as Ctx, peaks, stops, count: () => sources };
}

describe('sounds', () => {
  it.each(SOUND_NAMES)('%s is short and gentle', (name) => {
    const f = fakeContext();
    const end = renderSound(name, f.ctx, {} as AudioNode);
    expect(f.count()).toBeGreaterThan(0);
    expect(end - 10).toBeLessThan(0.5);
    expect(Math.max(...f.stops) - 10).toBeLessThan(0.5);
    // Per-voice peaks stay well under full scale (the master gain scales them down further).
    expect(Math.max(...f.peaks.filter((p) => p <= 1))).toBeLessThanOrEqual(0.6);
  });

  it('clamps the volume and remembers the switch', () => {
    setSoundConfig(false, 150);
    expect(soundConfig()).toEqual({ enabled: false, volume: 1 });
    setSoundConfig(true, -5);
    expect(soundConfig()).toEqual({ enabled: true, volume: 0 });
    setSoundConfig(true, Number.NaN);
    expect(soundConfig().volume).toBeCloseTo(0.6);
  });

  it('does nothing without Web Audio (tests, old webviews)', () => {
    setSoundConfig(true, 60);
    expect(() => playSound('correct')).not.toThrow();
  });
});
