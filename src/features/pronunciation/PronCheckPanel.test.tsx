// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/tts', () => ({ speak: vi.fn() }));
vi.mock('../../lib/store', () => ({ useLang: () => ({ lang: { id: 'ja' } }) }));

import { PronCheckPanel } from './PronParts';
import type { PronCheck } from './usePronunciationCheck';

afterEach(cleanup);

describe('PronCheckPanel when the speech engine check failed', () => {
  it('shows the reason once and a Try again button that checks again', async () => {
    const retryCheck = vi.fn();
    const check = { engine: 'failed', error: 'The speech engine could not be checked: boom', result: null, retryCheck } as unknown as PronCheck;
    render(<PronCheckPanel check={check} target={{ text: 'ねこ', reading: 'ねこ' }} idleHint="" recordingHint="" />);
    expect(screen.getAllByText(/could not be checked: boom/)).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retryCheck).toHaveBeenCalledTimes(1);
  });
});
