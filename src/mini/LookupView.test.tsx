// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Requester } from '../lib/miniProtocol';
import type { MiniMode } from './native';

vi.mock('./speech', () => ({ configureSpeech: vi.fn(), say: vi.fn(() => Promise.resolve(null)) }));
vi.mock('./lookup', async (importOriginal) => ({
  ...await importOriginal<typeof import('./lookup')>(),
  buildDictionary: vi.fn(() => ({})),
  lookUp: vi.fn((_, text: string) => [text === 'ありがとう'
    ? { word: 'ありがとう', reading: 'ありがとう', meaning: 'thank you', speak: 'ありがとう' }
    : { card: { id: 'v:v5-1', level: 'N5' }, word: '水', reading: 'みず', meaning: 'water', speak: '水' }]),
}));
vi.mock('../data/ja/vocab.json', () => ({ default: [] }));
vi.mock('../data/ja/lookup.tsv?raw', () => ({ default: '' }));
vi.mock('../data/ja/kanji.json', () => ({ default: [] }));

import { LookupView } from './LookupView';

const mode: MiniMode = { mode: 'lookup', text: '水', truncated: false, lang: 'ja', candidates: [], notice: null };
const settings = { audioSource: 'system', voices: {}, sounds: false, soundVolume: 50 };

function link() {
  const request = vi.fn((body: { kind: string }) => Promise.resolve(
    body.kind === 'settings' ? { lang: 'ja', ttsLocale: 'ja-JP', settings } : body.kind === 'has' ? { ids: [] } : { added: true, inStudy: true },
  ));
  return { requester: { request, dispose: vi.fn() } as unknown as Requester, request };
}

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('LookupView link to the main window', () => {
  it('asks for the settings, not a full hello', async () => {
    const { requester, request } = link();
    render(<LookupView mode={mode} connect={() => Promise.resolve(requester)} />);
    await waitFor(() => expect(request).toHaveBeenCalledWith(expect.objectContaining({ kind: 'has' })));
    const kinds = request.mock.calls.map(([b]) => (b as { kind: string }).kind);
    expect(kinds).toEqual(['settings', 'has']);
  });

  it('keeps the add button off until the link is ready, then adds', async () => {
    const { requester, request } = link();
    let ready!: (r: Requester) => void;
    render(<LookupView mode={mode} connect={() => new Promise<Requester>((res) => { ready = res; })} />);
    const add = await screen.findByRole('button', { name: /Add to my cards/ });
    expect((add as HTMLButtonElement).disabled).toBe(true);
    ready(requester);
    await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(add);
    expect(await screen.findByText(/Added to your cards/)).toBeTruthy();
    expect(request).toHaveBeenCalledWith(expect.objectContaining({ kind: 'add', cardId: 'v:v5-1' }));
  });

  it('enables the button and says yuyomi did not answer when the link fails', async () => {
    render(<LookupView mode={mode} connect={() => Promise.reject(new Error('no link'))} />);
    const add = await screen.findByRole('button', { name: /Add to my cards/ });
    await waitFor(() => expect((add as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(add);
    expect(await screen.findByText(/yuyomi did not answer/)).toBeTruthy();
  });

  it('shows a word outside the course without a level or an add button', async () => {
    const { requester, request } = link();
    render(<LookupView mode={{ ...mode, text: 'ありがとう', candidates: [] }} connect={() => Promise.resolve(requester)} />);
    expect(await screen.findByText(/thank you/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add to my cards/ })).toBeNull();
    await waitFor(() => expect(request).toHaveBeenCalledWith({ kind: 'has', lang: 'ja', cardIds: [] }));
  });
});
