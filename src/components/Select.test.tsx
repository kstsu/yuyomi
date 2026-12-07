// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select, type SelectOption } from './Select';

afterEach(cleanup);

const FRUIT: SelectOption<string>[] = [
  { value: 'apple', label: 'Apple' },
  { value: 'apricot', label: 'Apricot', disabled: true },
  { value: 'banana', label: 'Banana' },
  { value: 'blueberry', label: 'Blueberry' },
  { value: 'cherry', label: 'Cherry' },
];
const VOICES: SelectOption<number>[] = Array.from({ length: 4 }, (_, i) => ({ value: i, label: `Voice ${i + 1}` }));

/** Motion runs for real, with the OS setting ignored as in the app. */
function Shell({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}>{children}</LazyMotion></MotionConfig>;
}

function Harness<T extends string | number>({ initial, options, onChange }: {
  initial: T; options: SelectOption<T>[]; onChange?: (v: T) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <Shell>
      <span id="lbl">Fruit</span>
      <Select value={value} options={options} aria-labelledby="lbl" onChange={(v) => { setValue(v); onChange?.(v); }} />
      <button type="button">after</button>
    </Shell>
  );
}

const trigger = () => screen.getByRole('combobox', { name: 'Fruit' });
const activeLabel = () => document.getElementById(trigger().getAttribute('aria-activedescendant') ?? '')?.textContent;

describe('Select', () => {
  it('is a closed combobox named by its label and showing the selected option', () => {
    render(<Harness initial="banana" options={FRUIT} />);
    const t = trigger();
    expect(t).toHaveProperty('textContent', expect.stringContaining('Banana'));
    expect(t.getAttribute('aria-expanded')).toBe('false');
    expect(t.getAttribute('aria-haspopup')).toBe('listbox');
    expect(t.hasAttribute('aria-controls')).toBe(false);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('opens on click with listbox, option roles and aria-selected, then closes on a second click', async () => {
    const user = userEvent.setup();
    render(<Harness initial="banana" options={FRUIT} />);
    await user.click(trigger());
    const list = await screen.findByRole('listbox', { name: 'Fruit' });
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(trigger().getAttribute('aria-controls')).toBe(list.id);
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry']);
    expect(options.map((o) => o.getAttribute('aria-selected'))).toEqual(['false', 'false', 'true', 'false', 'false']);
    expect(options[1]?.getAttribute('aria-disabled')).toBe('true');
    expect(trigger().getAttribute('aria-activedescendant')).toBe(options[2]?.id);
    await user.click(trigger());
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });

  it.each(['{Enter}', ' ', '{ArrowDown}', '{ArrowUp}'])('opens from the keyboard with %j', async (key) => {
    const user = userEvent.setup();
    render(<Harness initial="apple" options={FRUIT} />);
    trigger().focus();
    await user.keyboard(key);
    expect(await screen.findByRole('listbox')).toBeTruthy();
    expect(activeLabel()).toBe('Apple');
  });

  it('moves with the arrows, skips disabled options, and stops at the ends', async () => {
    const user = userEvent.setup();
    render(<Harness initial="apple" options={FRUIT} />);
    trigger().focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(activeLabel()).toBe('Banana');
    await user.keyboard('{ArrowUp}');
    expect(activeLabel()).toBe('Apple');
    await user.keyboard('{ArrowUp}');
    expect(activeLabel()).toBe('Apple');
    await user.keyboard('{End}');
    expect(activeLabel()).toBe('Cherry');
    await user.keyboard('{ArrowDown}');
    expect(activeLabel()).toBe('Cherry');
    await user.keyboard('{Home}');
    expect(activeLabel()).toBe('Apple');
  });

  it('selects with Enter, closes, keeps focus and reports the value with its original type', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial={0} options={VOICES} onChange={onChange} />);
    trigger().focus();
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1);
    expect(typeof onChange.mock.calls[0]?.[0]).toBe('number');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(document.activeElement).toBe(trigger());
    expect(trigger().textContent).toContain('Voice 2');
  });

  it('selects with Space', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    trigger().focus();
    await user.keyboard('{ArrowDown}{ArrowDown} ');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('banana');
  });

  it('does not call onChange when the current option is chosen again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    trigger().focus();
    await user.keyboard('{Enter}{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('selects the option clicked with the mouse and ignores disabled ones', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    await user.click(trigger());
    await user.click(await screen.findByRole('option', { name: 'Apricot' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeTruthy();
    await user.click(screen.getByRole('option', { name: 'Cherry' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('cherry');
  });

  it('jumps to the option that starts with the typed letters, cycling on a repeated letter', async () => {
    const user = userEvent.setup();
    render(<Harness initial="apple" options={FRUIT} />);
    trigger().focus();
    await user.keyboard('{Enter}');
    await user.keyboard('b');
    expect(activeLabel()).toBe('Banana');
    await user.keyboard('b');
    expect(activeLabel()).toBe('Blueberry');
    await user.keyboard('{Escape}{Enter}');
    await user.keyboard('ch');
    expect(activeLabel()).toBe('Cherry');
  });

  it('opens on a typed letter when closed, and never lands on a disabled option', async () => {
    const user = userEvent.setup();
    render(<Harness initial="cherry" options={FRUIT} />);
    trigger().focus();
    await user.keyboard('a');
    expect(await screen.findByRole('listbox')).toBeTruthy();
    expect(activeLabel()).toBe('Apple');
    await user.keyboard('p');
    expect(activeLabel()).toBe('Apple');
  });

  it('closes on Escape without changing the value and returns focus to the trigger', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    await user.click(trigger());
    await screen.findByRole('listbox');
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}');
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('selects the active option on Tab and lets focus move on', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    trigger().focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    await user.tab();
    expect(onChange).toHaveBeenCalledExactlyOnceWith('banana');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'after' }));
  });

  it('closes on a click outside', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness initial="apple" options={FRUIT} onChange={onChange} />);
    await user.click(trigger());
    await screen.findByRole('listbox');
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps its keys away from page-level shortcuts while open', async () => {
    const user = userEvent.setup();
    const page = vi.fn();
    window.addEventListener('keydown', page);
    try {
      render(<Harness initial="apple" options={FRUIT} />);
      trigger().focus();
      await user.keyboard('{Enter}{ArrowDown}1 {Escape}');
      expect(page).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', page);
    }
  });

  it('opens into the dialog it sits in so the dialog stays modal', async () => {
    const user = userEvent.setup();
    render(
      <Shell>
        <div role="dialog" aria-modal="true" data-testid="dlg">
          <span id="lbl">Fruit</span>
          <Select value="apple" options={FRUIT} aria-labelledby="lbl" onChange={() => {}} />
        </div>
      </Shell>,
    );
    await user.click(trigger());
    const list = await screen.findByRole('listbox');
    expect(screen.getByTestId('dlg').contains(list)).toBe(true);
  });

  it('does not open when disabled', async () => {
    const user = userEvent.setup();
    render(<Shell><span id="lbl">Fruit</span><Select value="apple" options={FRUIT} aria-labelledby="lbl" disabled onChange={() => {}} /></Shell>);
    await user.click(trigger());
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('Select type-ahead from closed', () => {
  it('keeps matching across the letters that opened it', async () => {
    const user = userEvent.setup();
    render(<Harness initial="apple" options={FRUIT} />);
    trigger().focus();
    await user.keyboard('bl');
    expect(await screen.findByRole('listbox')).toBeTruthy();
    expect(activeLabel()).toBe('Blueberry');
  });
});
