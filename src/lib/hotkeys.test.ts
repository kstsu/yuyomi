import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOKUP_HOTKEY, DEFAULT_QUICK_HOTKEY, hotkeyFromEvent, hotkeyParts, parseHotkey, type KeyLike } from './hotkeys';

const ok = (hotkey: string) => ({ ok: true, hotkey });
const key = (code: string, mods: Partial<KeyLike> = {}): KeyLike => ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

describe('parseHotkey', () => {
  it('accepts the defaults as they are', () => {
    expect(parseHotkey(DEFAULT_QUICK_HOTKEY)).toEqual(ok('Ctrl+Alt+K'));
    expect(parseHotkey(DEFAULT_LOOKUP_HOTKEY)).toEqual(ok('Ctrl+Alt+L'));
  });

  it('canonicalizes case, spacing, aliases and modifier order', () => {
    expect(parseHotkey(' alt + control + k ')).toEqual(ok('Ctrl+Alt+K'));
    expect(parseHotkey('win+shift+alt+ctrl+7')).toEqual(ok('Ctrl+Alt+Shift+Win+7'));
    expect(parseHotkey('Super+Shift+f12')).toEqual(ok('Shift+Win+F12'));
  });

  it('needs two modifiers for letters and digits, one (not Shift alone) for F-keys', () => {
    expect(parseHotkey('Ctrl+K').ok).toBe(false);
    expect(parseHotkey('Shift+K').ok).toBe(false);
    expect(parseHotkey('Alt+Shift+K')).toEqual(ok('Alt+Shift+K'));
    expect(parseHotkey('Ctrl+F9')).toEqual(ok('Ctrl+F9'));
    expect(parseHotkey('F9').ok).toBe(false);
    expect(parseHotkey('Shift+F9').ok).toBe(false);
  });

  it('rejects malformed values with a message', () => {
    for (const bad of ['', '   ', 'Ctrl+Alt', 'Ctrl+Alt+K+L', 'Ctrl+Ctrl+K', 'Ctrl+Alt+F25', 'Ctrl+Alt+Space', 'Ctrl+Alt+', 'Ctrl+Alt+あ', 'x'.repeat(41)]) {
      const r = parseHotkey(bad);
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    }
    expect(parseHotkey(42).ok).toBe(false);
    expect(parseHotkey(null).ok).toBe(false);
  });
});

describe('hotkeyFromEvent', () => {
  it('waits while only modifiers are down', () => {
    expect(hotkeyFromEvent(key('ControlLeft', { ctrlKey: true }))).toBeNull();
    expect(hotkeyFromEvent(key('AltRight', { ctrlKey: true, altKey: true }))).toBeNull();
    expect(hotkeyFromEvent(key('MetaLeft', { metaKey: true }))).toBeNull();
  });

  it('builds the canonical string from the physical key', () => {
    expect(hotkeyFromEvent(key('KeyK', { ctrlKey: true, altKey: true }))).toEqual(ok('Ctrl+Alt+K'));
    expect(hotkeyFromEvent(key('Digit1', { ctrlKey: true, shiftKey: true }))).toEqual(ok('Ctrl+Shift+1'));
    expect(hotkeyFromEvent(key('F5', { altKey: true }))).toEqual(ok('Alt+F5'));
    expect(hotkeyFromEvent(key('KeyL', { altKey: true, metaKey: true }))).toEqual(ok('Alt+Win+L'));
  });

  it('explains keys and combinations it cannot use', () => {
    expect(hotkeyFromEvent(key('Space', { ctrlKey: true, altKey: true }))?.ok).toBe(false);
    expect(hotkeyFromEvent(key('Numpad1', { ctrlKey: true, altKey: true }))?.ok).toBe(false);
    expect(hotkeyFromEvent(key('KeyK', { ctrlKey: true }))?.ok).toBe(false);
  });
});

it('splits a hotkey into keys for display', () => {
  expect(hotkeyParts('Ctrl+Alt+K')).toEqual(['Ctrl', 'Alt', 'K']);
  expect(hotkeyParts('Alt+Win+K', 'mac')).toEqual(['Alt', 'Cmd', 'K']);
});
