import { afterEach, describe, expect, it, vi } from 'vitest';
import { SOUND_IDLE_MS, SOUND_NAMES, playSound, releaseSounds, renderSound, setSoundConfig, soundConfig, type Ctx } from './sounds';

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

  describe('audio context lifecycle', () => {
    /** A window whose AudioContext counts how many were opened and closed. */
    function installFakeAudio() {
      const made: { state: string; close: ReturnType<typeof vi.fn> }[] = [];
      class FakeAudioContext {
        state = 'running';
        currentTime = 0;
        sampleRate = 8000;
        destination = {};
        close = vi.fn(async () => { this.state = 'closed'; });
        resume = vi.fn(async () => undefined);
        createGain = () => ({ gain: { value: 0, setValueAtTime: () => undefined, linearRampToValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: <T>(n: T) => n, disconnect: () => undefined });
        createOscillator = () => ({ type: 'sine', frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: <T>(n: T) => n, start: () => undefined, stop: () => undefined });
        createBiquadFilter = () => ({ type: 'lowpass', Q: { value: 0 }, frequency: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: <T>(n: T) => n });
        createBuffer = (_c: number, len: number) => { const d = new Float32Array(len); return { getChannelData: () => d }; };
        createBufferSource = () => ({ buffer: null, connect: <T>(n: T) => n, start: () => undefined, stop: () => undefined });
        constructor() { made.push(this as never); }
      }
      vi.stubGlobal('window', { AudioContext: FakeAudioContext });
      return made;
    }
    afterEach(() => { releaseSounds(); vi.unstubAllGlobals(); vi.useRealTimers(); });

    it('creates the context lazily, reuses it, and closes it after the idle time', () => {
      vi.useFakeTimers();
      const made = installFakeAudio();
      setSoundConfig(true, 60);
      expect(made).toHaveLength(0);
      playSound('correct');
      playSound('flip');
      expect(made).toHaveLength(1);
      vi.advanceTimersByTime(SOUND_IDLE_MS - 1);
      expect(made[0].close).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2);
      expect(made[0].close).toHaveBeenCalledTimes(1);
    });

    it('each sound restarts the idle countdown, and a sound after closing opens a fresh context', () => {
      vi.useFakeTimers();
      const made = installFakeAudio();
      setSoundConfig(true, 60);
      playSound('correct');
      vi.advanceTimersByTime(SOUND_IDLE_MS - 1000);
      playSound('wrong');
      vi.advanceTimersByTime(SOUND_IDLE_MS - 1000);
      expect(made[0].close).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2000);
      expect(made[0].close).toHaveBeenCalledTimes(1);
      playSound('goal');
      expect(made).toHaveLength(2);
    });

    it('releaseSounds closes right away and is safe to call twice', () => {
      installFakeAudio();
      setSoundConfig(true, 60);
      playSound('correct');
      expect(() => { releaseSounds(); releaseSounds(); }).not.toThrow();
    });
  });
});
