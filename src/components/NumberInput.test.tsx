// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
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
    expect(onSave).toHaveBeenLastCalledWith(30);
    expect(onSave).not.toHaveBeenCalledWith(15);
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
