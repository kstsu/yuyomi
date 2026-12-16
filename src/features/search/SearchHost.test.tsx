// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchHost, type SearchModule } from './SearchHost';

afterEach(cleanup);

const working: SearchModule = { SearchOverlay: () => <div role="dialog">Search</div> };

function Harness({ load, onFailed }: { load: () => Promise<SearchModule>; onFailed: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>open</button>
      <SearchHost open={open} onClose={() => setOpen(false)} onFailed={onFailed} load={load} />
    </>
  );
}

describe('SearchHost', () => {
  it('closes and reports when the chunk fails to load, and the next open loads a working overlay', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const load = vi.fn<() => Promise<SearchModule>>().mockRejectedValueOnce(new Error('chunk failed')).mockResolvedValue(working);
    const onFailed = vi.fn();
    render(<Harness load={load} onFailed={onFailed} />);
    const user = userEvent.setup();

    await user.click(screen.getByText('open'));
    await waitFor(() => expect(onFailed).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByText('open'));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
    expect(onFailed).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
