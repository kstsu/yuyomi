/**
 * True while a key press belongs to the system keyboard's composition (kana, kanji or Hangul not confirmed yet).
 * Enter, Escape, Tab and the arrows then confirm, cancel or choose characters, so the app must leave them alone.
 * keyCode 229 covers presses the input method handles that are not flagged as composing.
 */
export function isImeKey(e: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
  return e.isComposing || e.keyCode === 229;
}
