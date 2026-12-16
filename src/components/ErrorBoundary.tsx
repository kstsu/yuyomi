import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * Keeps a failure in one part (a lazy chunk that did not load, a render error) from unmounting the whole window.
 * Renders nothing in its place and tells the parent through `onError`, which is where the failure is reported.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; onError: (error: Error) => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('A part of the window failed to load.', error, info.componentStack);
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
