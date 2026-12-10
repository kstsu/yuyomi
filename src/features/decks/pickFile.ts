/**
 * Getting an import file from the learner. In the desktop app Rust shows the Open dialog and reads the file
 * (an .apkg is unpacked and parsed there, so the page never handles the zip or the database). In a plain browser
 * (development) only text files can be imported, through a file input.
 */
import { isTauri } from '../../lib/env';
import { type ImportPreview, parseCardText, previewFromPick } from '../../lib/deckImport';

/** Same as MAX_TEXT_BYTES in src-tauri/src/anki.rs. */
const MAX_TEXT_BYTES = 8 * 1024 * 1024;

export type PickResult = { ok: true; preview: ImportPreview } | { ok: false; message: string } | null;

/** Desktop: open the dialog. Null when the learner cancels. */
export async function pickWithDialog(): Promise<PickResult> {
  const { invoke } = await import('@tauri-apps/api/core');
  let raw: unknown;
  try {
    raw = await invoke('deck_import_pick');
  } catch (e) {
    // Rust sends messages written for the learner.
    return { ok: false, message: typeof e === 'string' ? e : 'The file could not be read.' };
  }
  if (raw === null) return null;
  const preview = previewFromPick(raw);
  return preview ? { ok: true, preview } : { ok: false, message: 'The file could not be read.' };
}

/** Browser: a file from an <input type="file">. */
export async function readTextFile(file: File): Promise<PickResult> {
  if (file.size > MAX_TEXT_BYTES) return { ok: false, message: 'This text file is larger than 8 MB. Split it into smaller files and import them one by one.' };
  if (/\.apkg$/i.test(file.name)) return { ok: false, message: 'Anki packages can only be imported in the desktop app.' };
  try {
    return { ok: true, preview: parseCardText(await file.text(), file.name) };
  } catch (e) {
    console.error('Could not read the file', e);
    return { ok: false, message: 'The file could not be read.' };
  }
}

export const canPickWithDialog = isTauri;
