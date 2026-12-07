/**
 * Soft feedback sounds, synthesized with the Web Audio API (no audio files, nothing to license).
 *
 *  correct  a quiet wood-block tap
 *  wrong    a soft, low tone
 *  flip     a paper swish (card flip, answer reveal)
 *  goal     a small seal "thunk" when the daily goal is reached
 *
 * Every sound is under half a second and peaks well below full scale. The app sets the on/off switch and the
 * volume from Settings > Sounds with setSoundConfig().
 */

export type SoundName = 'correct' | 'wrong' | 'flip' | 'goal';
export const SOUND_NAMES: readonly SoundName[] = ['correct', 'wrong', 'flip', 'goal'];

/** The subset of AudioContext the recipes use (so they can be tested with a stand-in). */
export type Ctx = Pick<BaseAudioContext, 'currentTime' | 'sampleRate' | 'createOscillator' | 'createGain' | 'createBiquadFilter' | 'createBuffer' | 'createBufferSource'>;

let enabled = true;
let volume = 0.6;

/** On/off and volume (0-100) from settings. */
export function setSoundConfig(on: boolean, vol: number): void {
  enabled = on;
  volume = Math.min(1, Math.max(0, (Number.isFinite(vol) ? vol : 60) / 100));
}

export function soundConfig() { return { enabled, volume }; }

/** A gain envelope: silence, quick rise to `peak`, exponential fall to near zero by `end`. */
function envelope(g: GainNode, t: number, attack: number, peak: number, end: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
}

const noiseCache = new WeakMap<object, AudioBuffer>();
function noise(c: Ctx): AudioBuffer {
  let b = noiseCache.get(c);
  if (!b) {
    b = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(c, b);
  }
  return b;
}

function tone(c: Ctx, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, attack: number, peak: number, dur: number) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  envelope(g, t, attack, peak, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function hiss(c: Ctx, out: AudioNode, t: number, dur: number, peak: number, filter: BiquadFilterType, f0: number, f1: number, q: number, attack = 0.004) {
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noise(c);
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  envelope(g, t, attack, peak, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** Schedules one sound on `c`, into `out`. Returns when it ends (seconds, context time). */
export function renderSound(name: SoundName, c: Ctx, out: AudioNode): number {
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'correct': // wood block: two inharmonic partials that die quickly, plus a tiny click
      tone(c, out, 'sine', 1180, 1150, t, 0.002, 0.42, 0.09);
      tone(c, out, 'sine', 1870, 1840, t, 0.002, 0.16, 0.05);
      hiss(c, out, t, 0.018, 0.08, 'bandpass', 2600, 2600, 1.4, 0.001);
      return t + 0.11;
    case 'wrong': // soft low tone, gently falling, filtered so it never buzzes
      tone(c, out, 'triangle', 233, 196, t, 0.03, 0.3, 0.32);
      tone(c, out, 'sine', 117, 98, t, 0.03, 0.16, 0.32);
      return t + 0.34;
    case 'flip': // paper swish: a band of noise sweeping upward
      hiss(c, out, t, 0.17, 0.2, 'bandpass', 900, 4200, 0.9, 0.05);
      return t + 0.19;
    case 'goal': // seal thunk: a low knock with a short pressed-paper rustle and a soft wooden overtone
      tone(c, out, 'sine', 150, 68, t, 0.003, 0.55, 0.22);
      hiss(c, out, t, 0.05, 0.16, 'lowpass', 700, 300, 0.7, 0.002);
      tone(c, out, 'sine', 520, 500, t + 0.01, 0.002, 0.08, 0.07);
      return t + 0.24;
  }
}

/**
 * An open AudioContext keeps the browser's audio service and a render thread alive, which costs memory and
 * power. It is created on the first sound and closed after this long without one; the next sound makes a new one.
 */
export const SOUND_IDLE_MS = 30_000;

let ctx: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

function closeContext(): void {
  clearTimeout(idleTimer);
  idleTimer = undefined;
  const c = ctx;
  ctx = null;
  if (c && c.state !== 'closed') void c.close().catch(() => undefined);
}

/** Frees the audio context now (it is recreated on demand). */
export const releaseSounds = closeContext;

function context(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext !== 'function') return null;
  ctx ??= new window.AudioContext();
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  clearTimeout(idleTimer);
  idleTimer = setTimeout(closeContext, SOUND_IDLE_MS);
  return ctx;
}

/** Plays a sound if sounds are on. `preview` plays even when they are off (the Settings test buttons). */
export function playSound(name: SoundName, preview = false): void {
  if (!enabled && !preview) return;
  if (volume <= 0) return;
  const c = context();
  if (!c) return;
  try {
    const master = c.createGain();
    // Perceived loudness is roughly logarithmic: square the slider so low settings stay quiet.
    master.gain.value = 0.55 * volume * volume;
    master.connect(c.destination);
    const end = renderSound(name, c, master);
    setTimeout(() => master.disconnect(), Math.max(0, (end - c.currentTime) * 1000) + 200);
  } catch (e) {
    console.error('Could not play a sound', e);
  }
}
