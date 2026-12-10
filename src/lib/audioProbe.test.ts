import { afterEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ tauri: false, status: null as null | { supported: boolean; installed: boolean } | Error, voice: false }));
vi.mock('./env', () => ({ isTauri: () => env.tauri }));
vi.mock('./audio', () => ({
  ttsStatus: async () => { if (env.status instanceof Error) throw env.status; return env.status; },
}));
vi.mock('./voices', () => ({ waitForVoice: async () => (env.voice ? ({}) : null) }));

const { canSpeak, probeAudio, voiceNotice } = await import('./audioProbe');

afterEach(() => { env.tauri = false; env.status = null; env.voice = false; vi.restoreAllMocks(); });

describe('audio probe', () => {
  it('in a browser, depends on an operating-system voice', async () => {
    env.voice = true;
    expect(await probeAudio('ja-JP')).toEqual({ engine: 'web', systemVoice: true });
    env.voice = false;
    const p = await probeAudio('ja-JP');
    expect([voiceNotice(p), canSpeak(p)]).toEqual(['needVoice', false]);
  });

  it('in the desktop app, the installed offline voice is enough', async () => {
    env.tauri = true;
    env.status = { supported: true, installed: true };
    const p = await probeAudio('ko-KR');
    expect(p).toEqual({ engine: 'installed', systemVoice: null });
    expect([voiceNotice(p), canSpeak(p)]).toEqual(['ok', true]);
  });

  it('offers the download when the voice is missing, and can still speak with a system voice', async () => {
    env.tauri = true;
    env.status = { supported: true, installed: false };
    env.voice = true;
    const p = await probeAudio('ja-JP');
    expect([voiceNotice(p), canSpeak(p)]).toEqual(['needEngine', true]);
  });

  it('cannot speak with no engine and no system voice', async () => {
    env.tauri = true;
    env.status = { supported: false, installed: false };
    const p = await probeAudio('ja-JP');
    expect(p.engine).toBe('unsupported');
    expect(canSpeak(p)).toBe(false);
  });

  it('treats a failed status check as a missing engine', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    env.tauri = true;
    env.status = new Error('ipc down');
    expect((await probeAudio('ja-JP')).engine).toBe('missing');
  });
});
