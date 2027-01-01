// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState } from '../../lib/defaults';

const saveJsonFile = vi.hoisted(() => vi.fn());
const readAllDecks = vi.hoisted(() => vi.fn());
vi.mock('../../lib/exportFile', () => ({ saveJsonFile }));
vi.mock('../../lib/deckStore', () => ({ readAllDecks, restoreDeckFile: vi.fn() }));
vi.mock('../../lib/store', () => {
  const state = defaultState();
  return {
    useApp: () => ({ state, params: { settingsTab: 'backup' }, update: vi.fn() }),
    useLang: () => ({ lang: { id: 'ja', levels: [] } }),
  };
});
for (const m of ['Audio', 'Appearance', 'Sound', 'Desktop', 'Typing']) vi.doMock(`./${m}Settings`, () => ({ [`${m}Settings`]: () => null }));

const { SettingsPage } = await import('./SettingsPage');

const renderPage = () => render(<MotionConfig reducedMotion="never"><LazyMotion features={domAnimation}><SettingsPage /></LazyMotion></MotionConfig>);
const clickExport = async () => userEvent.click(screen.getByRole('button', { name: /export progress/i }));

beforeEach(() => { readAllDecks.mockResolvedValue({ files: {}, failed: [] }); vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); saveJsonFile.mockReset(); });

describe('Export progress', () => {
  it('says nothing when the Save dialog is cancelled', async () => {
    saveJsonFile.mockResolvedValue(null);
    renderPage();
    await clickExport();
    expect(saveJsonFile).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('names the saved file', async () => {
    saveJsonFile.mockResolvedValue({ name: 'my-backup.json' });
    renderPage();
    await clickExport();
    expect((await screen.findByRole('status')).textContent).toContain('Progress exported to my-backup.json.');
  });

  it('keeps the warning when some deck cards could not be included', async () => {
    readAllDecks.mockResolvedValue({ files: {}, failed: ['ko'] });
    saveJsonFile.mockResolvedValue({ name: 'my-backup.json' });
    renderPage();
    await clickExport();
    const text = (await screen.findByRole('alert')).textContent;
    expect(text).toContain('Progress exported to my-backup.json, but the deck cards for Korean');
  });

  it('shows a plain error when saving fails', async () => {
    saveJsonFile.mockRejectedValue('could not save the file: disk full');
    renderPage();
    await clickExport();
    expect((await screen.findByRole('alert')).textContent).toContain('Export failed: could not save the file: disk full');
  });
});
