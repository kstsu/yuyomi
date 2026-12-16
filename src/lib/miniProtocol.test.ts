import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkData, createRequester, MainNotReady, parseMiniRequest, parseMiniResponse, rateCard, waitForMain, type MiniRequest, type Transport } from './miniProtocol';

const intervals = { 1: '1m', 2: '6m', 3: '10m', 4: '4d' };
const card = { due: '2026-12-01T10:00:00.000Z', id: 'v:v5-1', front: '水', word: '水', reading: 'みず', meaning: 'water', speak: 'みず', intervals };
const settings = { audioSource: 'auto', voices: { ja: 0, ko: 2 }, sounds: true, soundVolume: 60 };
const hello = { lang: 'ja', ttsLocale: 'ja-JP', settings, due: [card], dueTotal: 1 };

describe('parseMiniRequest', () => {
  it('accepts each well-formed request', () => {
    expect(parseMiniRequest({ id: 'a', kind: 'hello' })).toEqual({ id: 'a', kind: 'hello' });
    expect(parseMiniRequest({ id: 'a', kind: 'settings', extra: 1 })).toEqual({ id: 'a', kind: 'settings' });
    expect(parseMiniRequest({ id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-12', due: 'd', grade: 3 })).toEqual({ id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-12', due: 'd', grade: 3 });
    expect(parseMiniRequest({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' })).toEqual({ id: 'a', kind: 'add', lang: 'ko', cardId: 'v:k1-7' });
    expect(parseMiniRequest({ id: 'a', kind: 'has', lang: 'ja', cardIds: ['k:水', 'v:v4-3'] })).toEqual({ id: 'a', kind: 'has', lang: 'ja', cardIds: ['k:水', 'v:v4-3'] });
  });

  it('accepts own deck cards for rating only', () => {
    expect(parseMiniRequest({ id: 'a', kind: 'rate', lang: 'ko', cardId: 'c:deckaaaa:card0001', due: 'd', grade: 3 })).toMatchObject({ kind: 'rate', cardId: 'c:deckaaaa:card0001' });
    expect(parseMiniRequest({ id: 'a', kind: 'rate', lang: 'ko', cardId: 'c:deckaaaa', due: 'd', grade: 3 })).toBeNull();
    expect(parseMiniRequest({ id: 'a', kind: 'add', lang: 'ja', cardId: 'c:deckaaaa:card0001' })).toBeNull();
  });

  it('drops extra fields instead of passing them on', () => {
    expect(parseMiniRequest({ id: 'a', kind: 'hello', html: '<img>' })).toEqual({ id: 'a', kind: 'hello' });
  });

  it('rejects anything malformed', () => {
    const bad: unknown[] = [
      null, 'hello', [], { kind: 'hello' }, { id: '', kind: 'hello' }, { id: 'x'.repeat(65), kind: 'hello' },
      { id: 'a', kind: 'delete' },
      { id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due: 'd', grade: 5 },
      { id: 'a', kind: 'rate', lang: 'ja', cardId: 'v:v5-1', grade: 3 },
      { id: 'a', kind: 'rate', lang: 'fr', cardId: 'v:v5-1', due: 'd', grade: 3 },
      { id: 'a', kind: 'rate', lang: 'ja', cardId: '__proto__', due: 'd', grade: 3 },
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
    const { due: _due, dueTotal: _total, ...settingsData } = hello;
    expect(checkData('settings', settingsData)).toEqual(settingsData);
    expect(checkData('settings', { ...settingsData, settings: { ...settingsData.settings, sounds: 'yes' } })).toBeNull();
    expect(checkData('settings', { ...settingsData, lang: 'fr' })).toBeNull();
    expect(checkData('rate', { intervals })).toEqual({ intervals });
    expect(checkData('add', { added: true, inStudy: null })).toEqual({ added: true, inStudy: null });
    expect(checkData('add', { added: 'yes' })).toBeNull();
    expect(checkData('has', { ids: ['v:v5-1'] })).toEqual({ ids: ['v:v5-1'] });
    expect(checkData('has', null)).toBeNull();
  });

  it('rejects hello settings that are not what the main window sends', () => {
    const bad: unknown[] = [
      {}, null, [],
      { ...settings, audioSource: 'loud' },
      { ...settings, voices: null },
      { ...settings, voices: { fr: 1 } },
      { ...settings, voices: { ja: -1 } },
      { ...settings, voices: { ja: 1.5 } },
      { ...settings, voices: { ja: 10 } },
      { ...settings, voices: { ja: '1' } },
      { ...settings, sounds: 'yes' },
      { ...settings, soundVolume: Number.NaN },
      { ...settings, soundVolume: -1 },
      { ...settings, soundVolume: 101 },
      { ...settings, soundVolume: '60' },
    ];
    for (const s of bad) expect(checkData('hello', { ...hello, settings: s }), JSON.stringify(s)).toBeNull();
  });

  it('accepts hello settings at the edges of their ranges', () => {
    const edges = { audioSource: 'system', voices: {}, sounds: false, soundVolume: 0 };
    expect(checkData('hello', { ...hello, settings: edges })).toEqual({ ...hello, settings: edges });
    expect(checkData('hello', { ...hello, settings: { ...settings, voices: { ja: 9 }, soundVolume: 100 } })).not.toBeNull();
  });

  it('requires dueTotal to be a whole number of cards', () => {
    for (const dueTotal of [Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5, '1', null]) {
      expect(checkData('hello', { ...hello, dueTotal }), String(dueTotal)).toBeNull();
    }
    expect(checkData('hello', { ...hello, due: [], dueTotal: 0 })).not.toBeNull();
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
    await expect(r.request({ kind: 'rate', lang: 'ja', cardId: 'v:v5-1', due: 'd', grade: 3 })).rejects.toThrow('This card is no longer in your flashcards.');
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

describe('rateCard', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const ratedCard = { ...card } as unknown as Parameters<typeof rateCard>[2];

  it('sends the card\'s due time and waits longer than a hello does', async () => {
    const { transport, sent } = fakeTransport(() => undefined);
    const r = createRequester(transport);
    const p = rateCard(r, 'ja', ratedCard, 3);
    const assertion = expect(p).rejects.toBeInstanceOf(MainNotReady);
    expect(sent[0]).toMatchObject({ kind: 'rate', cardId: 'v:v5-1', due: card.due, grade: 3 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent.filter((q) => q.kind === 'rate')).toHaveLength(1); // still waiting: 1.5 s would have given up by now
    await vi.advanceTimersByTimeAsync(20_000);
    await assertion;
  });

  it('after a timeout asks again and reports saved when the card has left the due list', async () => {
    let helloCalls = 0;
    const { transport } = fakeTransport((req) => {
      if (req.kind === 'rate') return undefined; // the answer never arrives in time
      helloCalls++;
      return { id: req.id, ok: true, data: { ...hello, due: [], dueTotal: 0 } };
    });
    const p = rateCard(createRequester(transport), 'ja', ratedCard, 3);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(p).resolves.toBe('saved');
    expect(helloCalls).toBe(1);
  });

  it('reports saved when the card is still listed but moved to a new due time', async () => {
    const { transport } = fakeTransport((req) => (req.kind === 'rate' ? undefined : { id: req.id, ok: true, data: { ...hello, due: [{ ...card, due: '2026-12-09T00:00:00.000Z' }] } }));
    const p = rateCard(createRequester(transport), 'ja', ratedCard, 3);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(p).resolves.toBe('saved');
  });

  it('reports not-saved only when the card is still due at the same time', async () => {
    const { transport } = fakeTransport((req) => (req.kind === 'rate' ? undefined : { id: req.id, ok: true, data: hello }));
    const p = rateCard(createRequester(transport), 'ja', ratedCard, 3);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(p).resolves.toBe('not-saved');
  });

  it('a late answer to the timed-out rating is ignored and does not disturb the next request', async () => {
    let deliver: (raw: unknown) => void = () => {};
    let lateId = '';
    const transport: Transport = {
      send: async (req) => { if (req.kind === 'rate') lateId = req.id; else queueMicrotask(() => deliver({ id: req.id, ok: true, data: hello })); },
      subscribe: (on) => { deliver = on; return () => {}; },
    };
    const r = createRequester(transport);
    const p = rateCard(r, 'ja', ratedCard, 3);
    await vi.advanceTimersByTimeAsync(8000);
    await expect(p).resolves.toBe('not-saved');
    // The main window finally answers the first rating: nothing waits for it any more.
    expect(() => deliver({ id: lateId, ok: true, data: { intervals } })).not.toThrow();
    await expect(r.request({ kind: 'hello' })).resolves.toEqual(hello);
  });

  it('throws MainNotReady when the main window stays silent for the re-check too', async () => {
    const { transport } = fakeTransport(() => undefined);
    const p = rateCard(createRequester(transport), 'ja', ratedCard, 3);
    const assertion = expect(p).rejects.toBeInstanceOf(MainNotReady);
    await vi.advanceTimersByTimeAsync(30_000);
    await assertion;
  });
});
