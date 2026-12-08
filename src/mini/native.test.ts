import { describe, expect, test, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ emitTo: vi.fn(), listen: vi.fn() }));

const { parseMode } = await import('./native');

describe('parseMode', () => {
  test('keeps a known notice on a look up', () => {
    const m = parseMode({ mode: 'lookup', text: '勉強', truncated: false, lang: 'ja', candidates: [], notice: 'from-terminal' });
    expect(m).toEqual({ mode: 'lookup', text: '勉強', truncated: false, lang: 'ja', candidates: [], notice: 'from-terminal' });
  });

  test('keeps a known notice on a problem', () => {
    expect(parseMode({ mode: 'lookupProblem', problem: 'no-selection', notice: 'clipboard-not-restored' }))
      .toEqual({ mode: 'lookupProblem', problem: 'no-selection', notice: 'clipboard-not-restored' });
  });

  test('accepts the terminal problem', () => {
    expect(parseMode({ mode: 'lookupProblem', problem: 'terminal', notice: null }))
      .toEqual({ mode: 'lookupProblem', problem: 'terminal', notice: null });
  });

  test('drops an unknown or missing notice but keeps the request', () => {
    expect(parseMode({ mode: 'lookupProblem', problem: 'clipboard-busy', notice: '<b>hi</b>' }))
      .toEqual({ mode: 'lookupProblem', problem: 'clipboard-busy', notice: null });
    expect(parseMode({ mode: 'lookup', text: 'x', lang: 'ko' })).toMatchObject({ notice: null });
  });

  test('rejects an unknown problem', () => {
    expect(parseMode({ mode: 'lookupProblem', problem: 'rm -rf', notice: null })).toBeNull();
  });
});
