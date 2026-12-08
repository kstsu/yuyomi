/**
 * True when a key press is aimed at a control (button, link, form field) that handles Enter and Space itself.
 * The quick review's own Enter and Space shortcut must leave those alone, or Enter on the Close button would
 * reveal the answer and swallow the click.
 */
export function isControlTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a[href], input, select, textarea, [role="button"], [contenteditable="true"]') !== null;
}
