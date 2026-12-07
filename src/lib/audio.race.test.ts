import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Controllable backend: every tts_speak call waits until the test resolves it.
const pending: { text: string; resolve: (b64: string) => void; reject: (e: Error) => void }[] = [];
vi.mock('./storage', () => ({ isTauri: () => true }));
vi.mock('./voices', () => ({ getVoice: () => null, ttsSupported: () => true }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: (cmd: string, args: { text?: string }) => {
    if (cmd === 'tts_status') return Promise.resolve({ installed: true, engine_bytes: 0, cache_bytes: 0, native_bytes: 0, dir: '' });
    if (cmd === 'tts_speak') return new Promise((resolve, reject) => pending.push({ text: args.text!, resolve, reject }));
    return Promise.reject(new Error('unexpected ' + cmd));
  },
}));

class FakeAudio {
  static all: FakeAudio[] = [];
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  paused = false;
  playError: Error | null = null;
  constructor(public src: string) { FakeAudio.all.push(this); }
  play() { return this.playError ? Promise.reject(this.playError) : Promise.resolve(); }
  pause() { this.paused = true; }
}

const created: string[] = [];
const revoked: string[] = [];
const cancel = vi.fn();
let n = 0;

const { play, PlayCancelled } = await import('./audio');
const settings = { audioSource: 'engine', voices: { ja: 0, ko: 0 } } as never;
const ctx = { settings, native: () => Promise.resolve({}) };
const req = (text: string) => ({ text, lang: 'ja', locale: 'ja-JP' });
const tick = () => new Promise((r) => setTimeout(r, 0));
const b64 = btoa('RIFF');

beforeEach(() => {
  pending.length = 0;
  FakeAudio.all = [];
  created.length = 0;
  revoked.length = 0;
  cancel.mockClear();
  n = 0;
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('speechSynthesis', { cancel, speak: vi.fn(), getVoices: () => [] });
  vi.stubGlobal('window', { speechSynthesis: {} });
  vi.stubGlobal('URL', { createObjectURL: () => { const u = `blob:${++n}`; created.push(u); return u; }, revokeObjectURL: (u: string) => revoked.push(u) });
});

describe('play() concurrency', () => {
  it('a newer request wins when the older one finishes synthesizing later', async () => {
    const first = play(req('one'), ctx);
    await tick();
    const second = play(req('two'), ctx);
    await tick();
    expect(pending.map((p) => p.text)).toEqual(['one', 'two']);
    pending[1].resolve(b64);
    await expect(second).resolves.toBe('engine');
    pending[0].resolve(b64); // stale result arrives afterwards
    await expect(first).rejects.toBeInstanceOf(PlayCancelled);
    expect(FakeAudio.all).toHaveLength(1); // the stale one never played
    expect(FakeAudio.all[0].paused).toBe(false);
  });

  it('stops the current audio and speechSynthesis at the start of each play', async () => {
    const first = play(req('one'), ctx);
    await tick();
    pending[0].resolve(b64);
    await first;
    const a1 = FakeAudio.all[0];
    cancel.mockClear();
    const second = play(req('two'), ctx);
    expect(a1.paused).toBe(true);
    expect(cancel).toHaveBeenCalled();
    expect(revoked).toContain('blob:1');
    await tick();
    pending[1].resolve(b64);
    await second;
    expect(FakeAudio.all).toHaveLength(2);
  });

  it('revokes the object URL when playback ends', async () => {
    const p = play(req('one'), ctx);
    await tick();
    pending[0].resolve(b64);
    await p;
    expect(revoked).toEqual([]);
    FakeAudio.all[0].onended!();
    expect(revoked).toEqual(['blob:1']);
  });

  it('revokes the object URL when audio errors or play() rejects', async () => {
    const p = play(req('one'), ctx);
    await tick();
    pending[0].resolve(b64);
    await p;
    FakeAudio.all[0].onerror!();
    expect(revoked).toEqual(['blob:1']);

    const orig = FakeAudio.prototype.play;
    FakeAudio.prototype.play = function (this: FakeAudio) { return Promise.reject(new Error('NotAllowed')); };
    const q = play(req('two'), ctx);
    await tick();
    pending[1].resolve(b64);
    await expect(q).rejects.toThrow('NotAllowed');
    expect(revoked).toEqual(['blob:1', 'blob:2']);
    FakeAudio.prototype.play = orig;
  });
});

afterEach(() => { for (const a of FakeAudio.all) a.onended?.(); }); // drop module-level "current" between tests
