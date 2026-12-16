// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../desktop/hotkeyStatus', () => ({ pauseHotkeys: vi.fn(async () => {}) }));
const { HotkeyInput } = await import('./HotkeyInput');
const { pauseHotkeys } = await import('../desktop/hotkeyStatus');

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function Two() {
  const common = { taken: null, registrationError: null, onChange: () => {} };
  return (
    <MotionConfig reducedMotion="never">
      <LazyMotion features={domAnimation}>
        <HotkeyInput {...common} label="Quick review" value="Ctrl+Alt+R" defaultValue="Ctrl+Alt+Q" />
        <HotkeyInput {...common} label="Look up" value="Ctrl+Alt+L" defaultValue="Ctrl+Alt+J" />
      </LazyMotion>
    </MotionConfig>
  );
}

describe('HotkeyInput button names', () => {
  it('gives each Change and Reset button a name that starts with its visible text and names its field', () => {
    render(<Two />);
    for (const field of ['Quick review', 'Look up']) {
      expect(screen.getByRole('button', { name: `Change ${field}` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Reset ${field}` })).toBeTruthy();
    }
  });
});

function Single({ onChange = () => {}, taken = null }: { onChange?: (h: string) => void; taken?: { hotkey: string; by: string } | null }) {
  return (
    <MotionConfig reducedMotion="never">
      <LazyMotion features={domAnimation}>
        <HotkeyInput label="Quick review" value="Ctrl+Alt+R" defaultValue="Ctrl+Alt+Q" taken={taken} registrationError={null} onChange={onChange} />
      </LazyMotion>
    </MotionConfig>
  );
}

const startRecording = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Change Quick review' }));
  return screen.getByRole('button', { name: /Press the new keys/ });
};
const chord = (code: string, mods: Record<string, boolean> = { ctrlKey: true, altKey: true }) => ({ key: code.slice(-1), code, ...mods });

describe('HotkeyInput recording', () => {
  it('asks for the new keys and pauses the global hotkeys when Change is clicked', () => {
    render(<Single />);
    expect(pauseHotkeys).not.toHaveBeenCalled();
    const recorder = startRecording();
    expect(document.activeElement).toBe(recorder);
    expect(pauseHotkeys).toHaveBeenLastCalledWith(true);
  });

  it('stops on Esc, keeps the value and resumes the global hotkeys', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} />);
    fireEvent.keyDown(startRecording(), { key: 'Escape', code: 'Escape' });
    expect(screen.getByRole('button', { name: 'Change Quick review' })).toBeTruthy();
    expect(screen.getByText('Ctrl Alt R')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
    expect(pauseHotkeys).toHaveBeenLastCalledWith(false);
  });

  it('records a pressed chord, saves it and resumes the global hotkeys', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} />);
    fireEvent.keyDown(startRecording(), chord('KeyK'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith('Ctrl+Alt+K');
    expect(screen.getByRole('button', { name: 'Change Quick review' })).toBeTruthy();
    expect(pauseHotkeys).toHaveBeenLastCalledWith(false);
  });

  it('keeps recording when only a modifier is pressed', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} />);
    const recorder = startRecording();
    fireEvent.keyDown(recorder, { key: 'Control', code: 'ControlLeft', ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Press the new keys')).toBeTruthy();
  });

  it('refuses keys without a modifier and keeps recording', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} />);
    fireEvent.keyDown(startRecording(), chord('KeyK', {}));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Press the new keys')).toBeTruthy();
  });

  it('refuses the keys the other feature uses', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} taken={{ hotkey: 'Ctrl+Alt+K', by: 'Look up' }} />);
    fireEvent.keyDown(startRecording(), chord('KeyK'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Look up already uses these keys. Pick other keys.');
  });

  it('does not save the keys it already has', () => {
    const onChange = vi.fn();
    render(<Single onChange={onChange} />);
    fireEvent.keyDown(startRecording(), chord('KeyR'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Change Quick review' })).toBeTruthy();
  });

  it('resumes the global hotkeys when it is removed while recording', () => {
    const { unmount } = render(<Single />);
    startRecording();
    unmount();
    expect(pauseHotkeys).toHaveBeenLastCalledWith(false);
  });
});
