import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const pending: { resolve: (b64: string) => void }[] = [];
vi.mock('./env', () => ({ isTauri: () => true }));
vi.mock('./voices', () => ({ getVoice: () => null, ttsSupported: () => true }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (cmd: string) => {
    if (cmd === 'tts_status') return Promise.resolve({ installed: true, engine_bytes: 0, cache_bytes: 0, native_bytes: 0, dir: '' });
    if (cmd === 'tts_speak') return new Promise((resolve) => pending.push({ resolve }));
    return Promise.reject(new Error('unexpected ' + cmd));
  },
}));

type Listener = () => void;
class FakeAudio {
  static all: FakeAudio[] = [];
  playbackRate = 1;
  onended: Listener | null = null;
  onerror: Listener | null = null;
  paused = false;
  ended = false;
  private listeners = new Map<string, Set<Listener>>();
  constructor(public src: string) { FakeAudio.all.push(this); }
  play() { return Promise.resolve(); }
  pause() { this.paused = true; this.emit('pause'); }
  addEventListener(ev: string, fn: Listener) {
    if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
    this.listeners.get(ev)!.add(fn);
  }
  removeEventListener(ev: string, fn: Listener) { this.listeners.get(ev)?.delete(fn); }
  emit(ev: string) { for (const fn of [...(this.listeners.get(ev) ?? [])]) fn(); }
  finish() { this.ended = true; this.onended?.(); this.emit('ended'); }
  listenerCount() { let n = 0; for (const s of this.listeners.values()) n += s.size; return n; }
}

const speech = { speaking: false, pending: false, cancel: vi.fn(), speak: vi.fn(), getVoices: () => [] };
const revoked: string[] = [];
let n = 0;

const { play, stopPlayback, playbackFinished, PlayCancelled } = await import('./audio');
const { speakAndWait, setAudioContext } = await import('./tts');
const ctx = { settings: { audioSource: 'engine', voices: { ja: 0, ko: 0 } } as never, native: () => Promise.resolve({}) };
const req = (text: string) => ({ text, lang: 'ja', locale: 'ja-JP' });
const tick = () => new Promise((r) => setTimeout(r, 0));
const b64 = btoa('RIFF');
const settle = async (i = 0) => { await tick(); pending[i].resolve(b64); await tick(); };

beforeEach(() => {
  vi.useRealTimers();
  pending.length = 0;
  FakeAudio.all = [];
  revoked.length = 0;
  n = 0;
  Object.assign(speech, { speaking: false, pending: false });
  speech.cancel.mockClear();
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('speechSynthesis', speech);
  vi.stubGlobal('window', { speechSynthesis: {}, setTimeout: (...a: Parameters<typeof setTimeout>) => globalThis.setTimeout(...a) });
  vi.stubGlobal('URL', { createObjectURL: () => `blob:${++n}`, revokeObjectURL: (u: string) => revoked.push(u) });
  setAudioContext('ja', 'ja-JP', ctx);
});
afterEach(() => { stopPlayback(); vi.useRealTimers(); });

describe('stopPlayback', () => {
  it('pauses and releases the playing audio and cancels speech', async () => {
    const p = play(req('one'), ctx);
    await settle();
    await p;
    speech.cancel.mockClear();
    stopPlayback();
    expect(FakeAudio.all[0].paused).toBe(true);
    expect(revoked).toEqual(['blob:1']);
    expect(speech.cancel).toHaveBeenCalled();
  });

  it('makes a play() that is still synthesizing reject with PlayCancelled', async () => {
    const p = play(req('one'), ctx);
    await tick();
    stopPlayback();
    pending[0].resolve(b64);
    await expect(p).rejects.toBeInstanceOf(PlayCancelled);
    expect(FakeAudio.all).toHaveLength(0);
  });

  it('is safe when nothing is playing', () => {
    expect(() => stopPlayback()).not.toThrow();
  });
});

describe('playbackFinished', () => {
  it('resolves when the audio ends and removes its listeners', async () => {
    const p = play(req('one'), ctx);
    await settle();
    await p;
    let done = false;
    void playbackFinished().then(() => { done = true; });
    await tick();
    expect(done).toBe(false);
    FakeAudio.all[0].finish();
    await tick();
    expect(done).toBe(true);
    expect(FakeAudio.all[0].listenerCount()).toBe(0);
  });

  it('resolves when the audio is stopped', async () => {
    const p = play(req('one'), ctx);
    await settle();
    await p;
    const f = playbackFinished();
    stopPlayback();
    await expect(f).resolves.toBeUndefined();
  });

  it('resolves when a newer play() replaces the audio', async () => {
    const p = play(req('one'), ctx);
    await settle();
    await p;
    const f = playbackFinished();
    void play(req('two'), ctx).catch(() => {});
    await expect(f).resolves.toBeUndefined();
  });

  it('resolves at once with nothing playing', async () => {
    await expect(playbackFinished()).resolves.toBeUndefined();
  });

  it('waits for an OS voice to stop speaking', async () => {
    vi.useFakeTimers();
    speech.speaking = true;
    let done = false;
    void playbackFinished().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(1000);
    expect(done).toBe(false);
    speech.speaking = false;
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toBe(true);
  });

  it('gives up on a voice that never reports finishing', async () => {
    vi.useFakeTimers();
    speech.speaking = true;
    let done = false;
    void playbackFinished(2000).then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(1800);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('speakAndWait', () => {
  it('resolves after the sound has finished', async () => {
    let done = false;
    void speakAndWait('one').then(() => { done = true; });
    await settle();
    expect(done).toBe(false);
    FakeAudio.all[0].finish();
    await tick();
    expect(done).toBe(true);
  });

  it('resolves when stopped mid-play', async () => {
    const p = speakAndWait('one');
    await settle();
    stopPlayback();
    await expect(p).resolves.toBeUndefined();
  });

  it('resolves when a newer sound replaces it mid-play', async () => {
    const first = speakAndWait('one');
    await settle();
    void speakAndWait('two').catch(() => {});
    await expect(first).resolves.toBeUndefined();
  });

  it('rejects with PlayCancelled when stopped before the sound started', async () => {
    const p = speakAndWait('one');
    await tick();
    stopPlayback();
    pending[0].resolve(b64);
    await expect(p).rejects.toBeInstanceOf(PlayCancelled);
  });

  it('rejects with PlayCancelled when a newer request replaced it before it started', async () => {
    const first = speakAndWait('one');
    await tick();
    const second = speakAndWait('two');
    await tick();
    pending[1].resolve(b64);
    pending[0].resolve(b64);
    await expect(first).rejects.toBeInstanceOf(PlayCancelled);
    await tick();
    FakeAudio.all[0].finish();
    await expect(second).resolves.toBeUndefined();
  });
});
