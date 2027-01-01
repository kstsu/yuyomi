import { describe, expect, it } from 'vitest';
import { onlyCommandKey, osOf, voiceHelp } from './platform';

describe('osOf', () => {
  it('reads the system from the webview', () => {
    expect(osOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0')).toBe('windows');
    expect(osOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)')).toBe('mac');
    expect(osOf('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')).toBe('linux');
  });
});

describe('onlyCommandKey', () => {
  const none = { ctrlKey: false, altKey: false, metaKey: false, shiftKey: false };
  it('is Ctrl on Windows and Linux, and ⌘ on a Mac', () => {
    for (const os of ['windows', 'linux'] as const) {
      expect(onlyCommandKey({ ...none, ctrlKey: true }, os)).toBe(true);
      expect(onlyCommandKey({ ...none, metaKey: true }, os)).toBe(false);
    }
    expect(onlyCommandKey({ ...none, metaKey: true }, 'mac')).toBe(true);
    expect(onlyCommandKey({ ...none, ctrlKey: true }, 'mac')).toBe(false);
  });
  it('allows no other key with it', () => {
    for (const extra of ['altKey', 'metaKey', 'shiftKey'] as const) {
      expect(onlyCommandKey({ ...none, ctrlKey: true, [extra]: true }, 'windows')).toBe(false);
    }
  });
});

it('only names settings that the system has', () => {
  expect(voiceHelp('Korean', '한국어 (Korean)', 'windows')).toContain('한국어 (Korean)');
  expect(voiceHelp('Korean', '한국어 (Korean)', 'mac')).not.toContain('Windows');
  expect(voiceHelp('Korean', '한국어 (Korean)', 'linux')).toBe('No Korean voice found. Download the offline voice in Settings > Sound.');
});
