import { OS, type Os } from './platform';

/**
 * Global hotkeys (quick review, look up): the same rules as src-tauri/src/desktop/hotkey.rs, which re-checks them
 * before registering. Stored spelling is canonical: modifiers in the order Ctrl, Alt, Shift, Win, then one key.
 */

export const DEFAULT_QUICK_HOTKEY = 'Ctrl+Alt+K';
export const DEFAULT_LOOKUP_HOTKEY = 'Ctrl+Alt+L';

export type HotkeyResult = { ok: true; hotkey: string } | { ok: false; error: string };

const MODIFIERS = ['Ctrl', 'Alt', 'Shift', 'Win'] as const;
type Modifier = (typeof MODIFIERS)[number];
const ALIASES: Record<string, Modifier> = { ctrl: 'Ctrl', control: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', super: 'Win', meta: 'Win' };
const MAX_LEN = 40;

/** What the keyboard calls the key that is stored as "Win". */
export const SYSTEM_KEY: Record<Os, string> = { windows: 'Win', mac: 'Cmd', linux: 'Super' };

const MSG = {
  empty: 'Press the keys you want to use.',
  unknownKey: 'Use a letter (A to Z), a number or an F-key.',
  noKey: 'Add a letter, a number or an F-key.',
  twoKeys: 'Use only one letter, number or F-key.',
  twoModifiers: `Use at least two of Ctrl, Alt, Shift and ${SYSTEM_KEY[OS]} with a letter or number.`,
  fkeyModifier: `Add Ctrl, Alt or ${SYSTEM_KEY[OS]} to the F-key.`,
} as const;

/** "K", "7" or "F9" for a valid key part, otherwise null. */
function keyName(part: string): string | null {
  const up = part.toUpperCase();
  if (/^[A-Z0-9]$/.test(up)) return up;
  const f = /^F([1-9]|1\d|2[0-4])$/.exec(up);
  return f ? `F${f[1]}` : null;
}

function build(mods: Set<Modifier>, key: string | null): HotkeyResult {
  if (!key) return { ok: false, error: MSG.noKey };
  const isF = key.startsWith('F') && key.length > 1;
  if (isF ? mods.size < 1 || (mods.size === 1 && mods.has('Shift')) : mods.size < 2) {
    return { ok: false, error: isF ? MSG.fkeyModifier : MSG.twoModifiers };
  }
  return { ok: true, hotkey: [...MODIFIERS.filter((m) => mods.has(m)), key].join('+') };
}

/** Validates and canonicalizes a stored or typed hotkey ("ctrl + alt + k" → "Ctrl+Alt+K"). */
export function parseHotkey(input: unknown): HotkeyResult {
  if (typeof input !== 'string' || !input.trim()) return { ok: false, error: MSG.empty };
  if (input.length > MAX_LEN) return { ok: false, error: MSG.unknownKey };
  const mods = new Set<Modifier>();
  let key: string | null = null;
  for (const raw of input.split('+')) {
    const part = raw.trim();
    const mod = ALIASES[part.toLowerCase()];
    if (mod) {
      if (mods.has(mod)) return { ok: false, error: MSG.twoModifiers };
      mods.add(mod);
      continue;
    }
    const k = keyName(part);
    if (!k) return { ok: false, error: MSG.unknownKey };
    if (key) return { ok: false, error: MSG.twoKeys };
    key = k;
  }
  return build(mods, key);
}

/** The subset of KeyboardEvent the recorder needs (so it can be tested without a DOM). */
export interface KeyLike { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }

const MODIFIER_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/;

/**
 * Turns a key press into a hotkey. Uses `code` (the physical key), so Shift+1 is "1", not "!", and keyboard
 * layouts don't change the result. Returns null while only modifier keys are down (keep listening).
 */
export function hotkeyFromEvent(e: KeyLike): HotkeyResult | null {
  if (MODIFIER_CODES.test(e.code)) return null;
  const m = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2}))$/.exec(e.code);
  const key = m ? keyName(m[1] ?? m[2] ?? m[3] ?? '') : null;
  if (!key) return { ok: false, error: MSG.unknownKey };
  const mods = new Set<Modifier>();
  if (e.ctrlKey) mods.add('Ctrl');
  if (e.altKey) mods.add('Alt');
  if (e.shiftKey) mods.add('Shift');
  if (e.metaKey) mods.add('Win');
  return build(mods, key);
}

/** "Ctrl+Alt+K" → ["Ctrl", "Alt", "K"], for showing each key in its own <kbd>. */
export const hotkeyParts = (hotkey: string, os: Os = OS): string[] => hotkey.split('+').map((k) => (k === 'Win' ? SYSTEM_KEY[os] : k));

/** Spoken form for screen readers and copy: "Ctrl Alt K". */
export const hotkeyLabel = (hotkey: string): string => hotkeyParts(hotkey).join(' ');
