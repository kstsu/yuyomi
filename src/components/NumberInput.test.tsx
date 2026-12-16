// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NumberInput } from './NumberInput';

afterEach(cleanup);

/** Holds the saved value like the settings store does and reports every save. */
function Harness({ initial, onSave }: { initial: number; onSave: (n: number) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <NumberInput aria-label="Gap" min={15} max={720} value={value} onCommit={(n) => { onSave(n); setValue(n); }} />
      <button type="button">elsewhere</button>
    </>
  );
}

describe('NumberInput', () => {
  it('lets the user type a value whose first digit is below the minimum', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '30');
    expect(input).toHaveProperty('value', '30');
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(30));
    expect(onSave).not.toHaveBeenCalledWith(15);
  });

  it('does not save the in-between value on the way to a longer number', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '20');
    await userEvent.type(input, '0');
    await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(200));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('saves a valid value at once on blur and does not save it again later', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '45');
    await userEvent.click(screen.getByRole('button', { name: 'elsewhere' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenLastCalledWith(45);
    await new Promise((r) => setTimeout(r, 600));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('saves a pending value when the field goes away', async () => {
    const onSave = vi.fn();
    const { unmount } = render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '45');
    expect(onSave).not.toHaveBeenCalled();
    unmount();
    expect(onSave).toHaveBeenCalledWith(45);
  });

  it('clamps an out-of-range value when the field loses focus', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '5');
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'elsewhere' }));
    expect(onSave).toHaveBeenLastCalledWith(15);
    expect(input).toHaveProperty('value', '15');
  });

  it('clamps on Enter and caps at the maximum', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.type(input, '9999{Enter}');
    expect(onSave).toHaveBeenLastCalledWith(720);
    expect(input).toHaveProperty('value', '720');
  });

  it('keeps the saved value when the field is left empty', async () => {
    const onSave = vi.fn();
    render(<Harness initial={90} onSave={onSave} />);
    const input = screen.getByLabelText('Gap');
    await userEvent.clear(input);
    await userEvent.tab();
    expect(onSave).not.toHaveBeenCalled();
    expect(input).toHaveProperty('value', '90');
  });
});
