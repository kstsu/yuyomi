// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const tauri = vi.hoisted(() => ({ on: true, invoke: vi.fn() }));
vi.mock('./env', () => ({ isTauri: () => tauri.on }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: tauri.invoke }));

const { saveJsonFile } = await import('./exportFile');

afterEach(() => { tauri.on = true; tauri.invoke.mockReset(); vi.restoreAllMocks(); });

describe('saveJsonFile', () => {
  it('sends the text and the suggested name to the Save dialog and returns the chosen file name', async () => {
    tauri.invoke.mockResolvedValue('C:\\Users\\me\\Documents\\mine.json');
    expect(await saveJsonFile('{"a":1}', 'learn-languages-progress-2026-12-15.json')).toEqual({ name: 'mine.json' });
    const [cmd, body, opts] = tauri.invoke.mock.calls[0]!;
    expect(cmd).toBe('save_json');
    expect(new TextDecoder().decode(body as Uint8Array)).toBe('{"a":1}');
    expect(opts).toEqual({ headers: { 'x-file-name': 'learn-languages-progress-2026-12-15.json' } });
  });

  it('returns null when the dialog is cancelled', async () => {
    tauri.invoke.mockResolvedValue(null);
    expect(await saveJsonFile('{}', 'x.json')).toBeNull();
  });

  it('lets a failed write through', async () => {
    tauri.invoke.mockRejectedValue('could not save the file: disk full');
    await expect(saveJsonFile('{}', 'x.json')).rejects.toBe('could not save the file: disk full');
  });

  it('downloads in a plain browser', async () => {
    tauri.on = false;
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:1', revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    expect(await saveJsonFile('{}', 'x.json')).toEqual({ name: 'x.json' });
    expect(click).toHaveBeenCalledOnce();
    expect(tauri.invoke).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
