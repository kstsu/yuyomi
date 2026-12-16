// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from './ErrorBoundary';

function Broken(): never {
  throw new Error('chunk failed');
}

describe('ErrorBoundary', () => {
  it('shows its children when nothing fails', () => {
    render(<ErrorBoundary onError={vi.fn()}><p>fine</p></ErrorBoundary>);
    expect(screen.getByText('fine')).toBeTruthy();
  });

  it('keeps the rest of the page and reports a failing child once', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    render(<div><p>window</p><ErrorBoundary onError={onError}><Broken /></ErrorBoundary></div>);
    expect(screen.getByText('window')).toBeTruthy();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0].message).toBe('chunk failed');
    spy.mockRestore();
  });
});
