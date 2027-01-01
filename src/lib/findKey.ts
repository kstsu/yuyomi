import { onlyCommandKey } from './platform';

/** The subset of KeyboardEvent needed here (so it can be tested without a DOM). */
export type FindKeyLike = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>;

/**
 * True for Ctrl+F (⌘F on a Mac) with no other modifier. Every window claims this key, or WebView2 opens its
 * own find-in-page bar over the app.
 *
 * The physical key (`code`) counts only when the press gives no Latin letter: a Cyrillic or Hangul layout, or an IME
 * that reports "Process". On Dvorak or Colemak the physical F key types another letter, and that shortcut isn't ours.
 */
export function isFindKey(e: FindKeyLike): boolean {
  if (!onlyCommandKey(e)) return false;
  return /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() === 'f' : e.code === 'KeyF';
}
