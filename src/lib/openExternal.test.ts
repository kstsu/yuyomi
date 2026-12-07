import { beforeEach, describe, expect, it, vi } from 'vitest';

const openUrl = vi.fn(() => Promise.resolve());
let tauri = false;
vi.mock('./storage', () => ({ isTauri: () => tauri }));
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl }));
const { isHttpsUrl, openExternal } = await import('./openExternal');

const windowOpen = vi.fn();
beforeEach(() => { openUrl.mockClear(); windowOpen.mockClear(); tauri = false; vi.stubGlobal('window', { open: windowOpen }); });

describe('openExternal', () => {
  it('accepts only https', () => {
    expect(isHttpsUrl('https://example.com/a')).toBe(true);
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'file:///etc/passwd', 'ftp://x', 'example.com', '']) expect(isHttpsUrl(bad)).toBe(false);
  });
  it('uses the opener plugin in the desktop app', async () => {
    tauri = true;
    await openExternal('https://example.com/x');
    expect(openUrl).toHaveBeenCalledWith('https://example.com/x');
    expect(windowOpen).not.toHaveBeenCalled();
  });
  it('falls back to window.open in a browser, without opener access', async () => {
    await openExternal('https://example.com/x');
    expect(windowOpen).toHaveBeenCalledWith('https://example.com/x', '_blank', 'noopener,noreferrer');
    expect(openUrl).not.toHaveBeenCalled();
  });
  it('ignores non-https urls everywhere', async () => {
    tauri = true;
    await openExternal('http://example.com');
    await openExternal('javascript:alert(1)');
    tauri = false;
    await openExternal('file:///c:/x');
    expect(openUrl).not.toHaveBeenCalled();
    expect(windowOpen).not.toHaveBeenCalled();
  });
});
