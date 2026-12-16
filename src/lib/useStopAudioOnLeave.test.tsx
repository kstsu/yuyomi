// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const stopPlayback = vi.hoisted(() => vi.fn());
vi.mock('./tts', () => ({ stopPlayback }));

import { useStopAudioOnLeave } from './useStopAudioOnLeave';

function Page() { useStopAudioOnLeave(); return null; }

afterEach(() => { cleanup(); stopPlayback.mockClear(); });

describe('useStopAudioOnLeave', () => {
  it('stops playback when the page unmounts, and not before', () => {
    const { unmount } = render(<Page />);
    expect(stopPlayback).not.toHaveBeenCalled();
    unmount();
    expect(stopPlayback).toHaveBeenCalledTimes(1);
  });
});
