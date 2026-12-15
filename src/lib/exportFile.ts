import { isTauri } from './env';

/** Where a saved file went: its name, or null when the learner cancelled the Save dialog. */
export type SavedFile = { name: string } | null;

/** The file name at the end of a path (either kind of slash). */
const baseName = (path: string): string => path.split(/[\\/]/).pop() || path;

/**
 * Saves JSON text through the native Save dialog in the app (the learner picks the folder and name), or as a
 * download in a plain browser. Resolves to null when the dialog was cancelled; throws if the file could not be
 * written.
 */
export async function saveJsonFile(text: string, suggestedName: string): Promise<SavedFile> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const path = await invoke<string | null>('save_json', new TextEncoder().encode(text), { headers: { 'x-file-name': suggestedName } });
    return path ? { name: baseName(path) } : null;
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: suggestedName });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { name: suggestedName };
}
