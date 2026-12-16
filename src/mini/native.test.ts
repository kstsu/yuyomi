import { describe, expect, test, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

const { parseAppearance, parseMode } = await import('./native');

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

describe('parseAppearance', () => {
  const fallback = { theme: 'system', accent: '', language: 'ja' };

  test.each([
    ['dark theme, accent and Korean', { theme: 'dark', accent: '#c0392b', language: 'ko' }, { theme: 'dark', accent: '#c0392b', language: 'ko' }],
    ['light theme and Japanese', { theme: 'light', accent: 'teal', language: 'ja' }, { theme: 'light', accent: 'teal', language: 'ja' }],
    ['system theme as given', { theme: 'system', accent: 'teal', language: 'ko' }, { theme: 'system', accent: 'teal', language: 'ko' }],
    ['an empty object', {}, fallback],
    ['null', null, fallback],
    ['a string', 'dark', fallback],
    ['an array', ['dark'], fallback],
    ['a missing theme', { accent: 'teal', language: 'ko' }, { theme: 'system', accent: 'teal', language: 'ko' }],
    ['a theme of the wrong type', { theme: 1, accent: 'teal', language: 'ko' }, { theme: 'system', accent: 'teal', language: 'ko' }],
    ['an unknown theme', { theme: 'sepia', accent: 'teal', language: 'ko' }, { theme: 'system', accent: 'teal', language: 'ko' }],
    ['a missing accent', { theme: 'dark', language: 'ko' }, { theme: 'dark', accent: '', language: 'ko' }],
    ['an accent of the wrong type', { theme: 'dark', accent: 7, language: 'ko' }, { theme: 'dark', accent: '', language: 'ko' }],
    ['a missing language', { theme: 'dark', accent: 'teal' }, { theme: 'dark', accent: 'teal', language: 'ja' }],
    ['a language of the wrong type', { theme: 'dark', accent: 'teal', language: true }, { theme: 'dark', accent: 'teal', language: 'ja' }],
    ['an unknown language', { theme: 'dark', accent: 'teal', language: 'fr' }, { theme: 'dark', accent: 'teal', language: 'ja' }],
  ])('%s', (_name, input, expected) => {
    expect(parseAppearance(input)).toEqual(expected);
  });
});
