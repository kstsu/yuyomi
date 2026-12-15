// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('../../lib/tts', () => ({ stopPlayback: vi.fn(() => { calls.push('stopPlayback'); }) }));
vi.mock('../../lib/recorder', () => ({
  blobToBase64: vi.fn(),
  Recorder: class {
    async start() { calls.push('recorder.start'); }
    cancel() {}
  },
}));
vi.mock('../../lib/whisper', () => ({ setupWhisper: vi.fn(), transcribe: vi.fn(), whisperStatus: vi.fn(() => new Promise(() => {})) }));
vi.mock('../../lib/sounds', () => ({ playSound: vi.fn() }));
vi.mock('../../lib/store', () => ({
  useApp: () => ({ state: { settings: { whisperModel: 'base' } } }),
  useLang: () => ({ lang: { whisperLanguage: 'ja' }, logActivity: vi.fn(), logMistake: vi.fn() }),
}));

import { usePronunciationCheck } from './usePronunciationCheck';

describe('usePronunciationCheck', () => {
  beforeEach(() => { calls.length = 0; });

  it('silences the app\'s own audio before the recorder starts', async () => {
    const { result } = renderHook(() => usePronunciationCheck());
    await act(async () => { await result.current.toggleRecord({ text: 'こんにちは', reading: 'こんにちは' }); });
    expect(calls).toEqual(['stopPlayback', 'recorder.start']);
    expect(result.current.recording).toBe(true);
  });
});
