/**
 * The copy of the theme and accent that public/theme-boot.js applies before the first paint of the next start
 * (the real settings load asynchronously, so without it a Light user or a custom accent would flash the defaults).
 */
import { accentVars } from './color';
import type { Theme } from './types';

export const THEME_BOOT_KEY = 'kotoba-theme';
export const ACCENT_BOOT_KEY = 'kotoba-accent';

export interface BootCopyInput { ready: boolean; loadProblem: unknown; theme: Theme; accent: string }

/**
 * Writes the copy, unless the settings in memory are not the user's: before they have loaded, or after a failed
 * load (damaged data), when the store holds defaults and writing them would make every later start open dark.
 * Returns whether it wrote.
 */
export function mirrorForBoot(storage: Pick<Storage, 'setItem'>, { ready, loadProblem, theme, accent }: BootCopyInput): boolean {
  if (!ready || loadProblem) return false;
  try {
    storage.setItem(THEME_BOOT_KEY, theme);
    storage.setItem(ACCENT_BOOT_KEY, JSON.stringify(accentVars(accent)));
    return true;
  } catch {
    return false; // storage unavailable: the first paint stays on the defaults
  }
}
