import { isTauri } from './storage';

/** Only https links are ever opened from the app. */
export function isHttpsUrl(url: string): boolean {
  try { return new URL(url).protocol === 'https:'; } catch { return false; }
}

/**
 * Open a link in the system browser (desktop app, via tauri-plugin-opener) or a new tab (plain browser).
 * Anything that is not an https URL is ignored. `target="_blank"` does nothing in a Tauri webview, hence this helper.
 */
export async function openExternal(url: string): Promise<void> {
  if (!isHttpsUrl(url)) return;
  const href = new URL(url).href;
  if (isTauri()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(href);
  } else {
    window.open(href, '_blank', 'noopener,noreferrer');
  }
}
