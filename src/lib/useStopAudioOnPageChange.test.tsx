// @vitest-environment jsdom
import { useEffect } from 'react';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const stopPlayback = vi.hoisted(() => vi.fn());
vi.mock('./tts', () => ({ stopPlayback }));

import { useStopAudioOnPageChange } from './useStopAudioOnPageChange';

afterEach(() => { cleanup(); stopPlayback.mockClear(); });

describe('useStopAudioOnPageChange', () => {
  it('stops playback when the page changes, and not while it stays', () => {
    const { rerender } = renderHook(({ page }) => useStopAudioOnPageChange('ja', page), { initialProps: { page: 'listening' } });
    rerender({ page: 'listening' });
    expect(stopPlayback).not.toHaveBeenCalled();
    rerender({ page: 'dashboard' });
    expect(stopPlayback).toHaveBeenCalledTimes(1);
  });

  it('stops playback when the language changes on the same page', () => {
    const { rerender } = renderHook(({ lang }) => useStopAudioOnPageChange(lang, 'listening'), { initialProps: { lang: 'ja' } });
    rerender({ lang: 'ko' });
    expect(stopPlayback).toHaveBeenCalledTimes(1);
  });

  it('stops playback before the next page starts its own', () => {
    const order: string[] = [];
    stopPlayback.mockImplementation(() => order.push('stop'));
    const { rerender } = renderHook(({ page }) => {
      useStopAudioOnPageChange('ja', page);
      useEffect(() => { if (page === 'shadowing') order.push('next page plays'); }, [page]);
    }, { initialProps: { page: 'listening' } });
    rerender({ page: 'shadowing' });
    expect(order).toEqual(['stop', 'next page plays']);
  });
});
