/**
 * Calls `onChange` once when the app's look changes: another theme (data-theme) or accent (inline custom
 * properties in style) on <html>. Changes made in the same frame (a theme and an accent together, several accent
 * variables) give one call. The `theme-morph` class that App.tsx toggles around every change is not watched: it
 * changes no colour by itself, and watching it made each change fire several times.
 * Returns a function that stops watching.
 */
export function watchLook(root: HTMLElement, onChange: () => void): () => void {
  let frame = 0;
  const mo = new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; onChange(); });
  });
  mo.observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  return () => { mo.disconnect(); if (frame) cancelAnimationFrame(frame); frame = 0; };
}
