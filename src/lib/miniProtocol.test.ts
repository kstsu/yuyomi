import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkData, createRequester, MainNotReady, parseMiniRequest, parseMiniResponse, waitForMain, type MiniRequest, type Transport } from './miniProtocol';

const intervals = { 1: '1m', 2: '6m', 3: '10m', 4: '4d' };
const card = { id: 'v:v5-1', front: '水', word: '水', reading: 'みず', meaning: 'water', speak: 'みず', intervals };
const hello = { lang: 'ja', ttsLocale: 'ja-JP', settings: {}, due: [card], dueTotal: 1 };

describe('parseMiniRequest', () => {
  it('accepts each well-formed request', () => {
    expect(parseMiniRequest({ id: 'a', kind: 'hello' })).toEqual({ id: 'a', kind: 'hello' });
    expect(parseMiniRequest({ id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-12', grade: 3 })).toEqual({ id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-12', grade: 3 });
    expect(parseMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' })).toEqual({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' });
    expect(parseMiniRequest({ id: 'a', kind: 'has', lang: 'ja', cardIds: ['k:水', 'v:v4-3'] })).toEqual({ id: 'a', kind: 'has', lang: 'ja', cardIds: ['k:水', 'v:v4-3'] });
  });

  it('drops extra fields instead of passing them on', () => {
    expect(parseMiniRequest({ id: 'a', kind: 'hello', html: '<img>' })).toEqual({ id: 'a', kind: 'hello' });
  });

  it('rejects anything malformed', () => {
    const bad: unknown[] = [
      null, 'hello', [], { kind: 'hello' }, { id: '', kind: 'hello' }, { id: 'x'.repeat(65), kind: 'hello' },
      { id: 'a', kind: 'delete' },
      { id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', grade: 5 },
      { id: 'a', kind: 'rate', lang: 'fr', cardId: 'v:v5-1', grade: 3 },
      { id: 'a', kind: 'rate', lang: 'ja', cardId: '__proto__', grade: 3 },
      { id: 'a', kind: 'add', lang: 'ja', cardId: 'v:k1-1' },
      { id: 'a', kind: 'add', lang: 'ko', cardId: 'k:水' },
      { id: 'a', kind: 'has', lang: 'ja', cardIds: 'v:v5-1' },
      { id: 'a', kind: 'has', lang: 'ja', cardIds: Array.from({ length: 21 }, (_, i) => `v:v5-${i}`) },
    ];
    for (const raw of bad) expect(parseMiniRequest(raw), JSON.stringify(raw)).toBeNull();
  });
});

describe('parseMiniResponse and checkData', () => {
  it('accepts answers and failures, trimming long errors', () => {
    expect(parseMiniResponse({ id: 'a', ok: true, data: 1 })).toEqual({ id: 'a', ok: true, data: 1 });
    const res = parseMiniResponse({ id: 'a', ok: false, error: 'x'.repeat(400) });
    expect(res && !res.ok && res.error.length).toBe(300);
    expect(parseMiniResponse({ id: 'a', ok: 'yes' })).toBeNull();
    expect(parseMiniResponse({ id: 'a', ok: false })).toBeNull();
  });

  it('checks the data shape for each kind', () => {
    expect(checkData('hello', hello)).toEqual(hello);
    expect(checkData('hello', { ...hello, lang: 'fr' })).toBeNull();
    expect(checkData('hello', { ...hello, due: [{ ...card, intervals: { 1: '1m' } }] })).toBeNull();
    expect(checkData('rate', { intervals })).toEqual({ intervals });
    expect(checkData('add', { added: true, inStudy: null })).toEqual({ added: true, inStudy: null });
    expect(checkData('add', { added: 'yes' })).toBeNull();
    expect(checkData('has', { ids: ['v:v5-1'] })).toEqual({ ids: ['v:v5-1'] });
    expect(checkData('has', null)).toBeNull();
  });
});

/** A fake main window: answers each request with `answer(req)`, or never if it returns undefined. */
function fakeTransport(answer: (req: MiniRequest) => unknown) {
  let listener: ((raw: unknown) => void) | null = null;
  const sent: MiniRequest[] = [];
  const transport: Transport = {
    send: async (req) => {
      sent.push(req);
      const res = answer(req);
      if (res !== undefined) queueMicrotask(() => listener?.(res));
    },
    subscribe: (on) => { listener = on; return () => { listener = null; }; },
  };
  return { transport, sent, isSubscribed: () => listener !== null };
}

describe('createRequester', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('resolves with the checked data of the matching answer', async () => {
    const { transport, sent } = fakeTransport((req) => ({ id: req.id, ok: true, data: { added: true, inStudy: true } }));
    const r = createRequester(transport);
    await expect(r.request({ kind: 'add', lang: 'ja', cardId: 'v:v5-1' })).resolves.toEqual({ added: true, inStudy: true });
    expect(sent[0]).toMatchObject({ kind: 'add', lang: 'ja', cardId: 'v:v5-1' });
    expect(typeof sent[0]?.id).toBe('string');
  });

  it('ignores answers to other requests and rejects with MainNotReady after the timeout', async () => {
    const { transport } = fakeTransport(() => ({ id: 'someone-else', ok: true, data: { added: true } }));
    const r = createRequester(transport, 1000);
    const p = r.request({ kind: 'add', lang: 'ja', cardId: 'v:v5-1' });
    const assertion = expect(p).rejects.toBeInstanceOf(MainNotReady);
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('passes on the main window\'s error message', async () => {
    const { transport } = fakeTransport((req) => ({ id: req.id, ok: false, error: 'This card is no longer in your flashcards.' }));
    const r = createRequester(transport);
    await expect(r.request({ kind: 'rate', lang: 'ja', cardId: 'v:v5-1', grade: 3 })).rejects.toThrow('This card is no longer in your flashcards.');
  });

  it('rejects an answer with the wrong shape', async () => {
    const { transport } = fakeTransport((req) => ({ id: req.id, ok: true, data: { added: 'maybe' } }));
    const r = createRequester(transport);
    await expect(r.request({ kind: 'add', lang: 'ja', cardId: 'v:v5-1' })).rejects.toThrow(/does not understand/);
  });

  it('rejects when sending fails', async () => {
    const r = createRequester({ send: () => Promise.reject(new Error('no window')), subscribe: () => () => {} });
    await expect(r.request({ kind: 'hello' })).rejects.toThrow('no window');
  });

  it('dispose unsubscribes and rejects what is still pending', async () => {
    const { transport, isSubscribed } = fakeTransport(() => undefined);
    const r = createRequester(transport);
    const p = r.request({ kind: 'hello' });
    r.dispose();
    await expect(p).rejects.toBeInstanceOf(MainNotReady);
    expect(isSubscribed()).toBe(false);
  });
});

describe('waitForMain', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('keeps saying hello until the main window answers', async () => {
    let calls = 0;
    const { transport } = fakeTransport((req) => (++calls < 3 ? undefined : { id: req.id, ok: true, data: hello }));
    const p = waitForMain(createRequester(transport), 12_000, 1000);
    await vi.advanceTimersByTimeAsync(2000);
    await expect(p).resolves.toEqual(hello);
    expect(calls).toBe(3);
  });

  it('gives up with MainNotReady after the total time', async () => {
    const { transport, sent } = fakeTransport(() => undefined);
    const p = waitForMain(createRequester(transport), 5000, 1000);
    const assertion = expect(p).rejects.toBeInstanceOf(MainNotReady);
    await vi.advanceTimersByTimeAsync(6000);
    await assertion;
    expect(sent.length).toBe(5);
  });
});
