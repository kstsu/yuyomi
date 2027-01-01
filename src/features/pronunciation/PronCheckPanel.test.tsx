// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../lib/tts', () => ({ speak: vi.fn() }));
vi.mock('../../lib/store', () => ({ useLang: () => ({ lang: { id: 'ja' } }) }));

import { PronCheckPanel } from './PronParts';
import type { PronCheck } from './usePronunciationCheck';

afterEach(cleanup);

const button = (name: RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });

describe('PronCheckPanel before the speech checker is downloaded', () => {
  it('offers the download with the size still missing and shows Record turned off', async () => {
    const install = vi.fn();
    const check = { engine: 'missing', status: { missing_bytes: 2_110_765 }, progress: null, error: null, result: null, install } as unknown as PronCheck;
    render(<PronCheckPanel check={check} target={{ text: 'ねこ', reading: 'ねこ' }} idleHint="" recordingHint="" />);
    expect(button(/record/i).disabled).toBe(true);
    await userEvent.click(button(/download \(3 MB\)/i));
    expect(install).toHaveBeenCalledTimes(1);
  });
});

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
