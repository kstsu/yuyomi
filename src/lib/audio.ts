/**
 * Audio playback with a fallback chain:
 *   1. native-speaker recording (Lingua Libre / Tatoeba, downloaded on demand and cached)
 *   2. offline voice engine (Supertonic via sherpa-onnx, downloaded on first use)
 *   3. OS speechSynthesis, only if a voice for the language exists
 * `chooseSource` is pure so it can be unit-tested.
 */
import type { NativeRecording, Settings } from './types';
import { isTauri } from './env';
import { getVoice, ttsSupported } from './voices';

export type AudioSource = 'native' | 'engine' | 'system' | 'none';

export interface SourceInputs {
  setting: Settings['audioSource'];
  hasNative: boolean;
  engineInstalled: boolean;
  systemVoice: boolean;
}

export function chooseSource(i: SourceInputs): AudioSource[] {
  const chain: AudioSource[] = [];
  if (i.setting === 'auto' && i.hasNative) chain.push('native');
  if (i.setting !== 'system' && i.engineInstalled) chain.push('engine');
  if (i.systemVoice) chain.push('system');
  return chain.length ? chain : ['none'];
}

export interface TtsStatus { supported: boolean; installed: boolean; engine_bytes: number; cache_bytes: number; native_bytes: number; dir: string }
export interface TtsProgress { stage: 'engine' | 'model'; downloaded: number; total: number }

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

let engineInstalled: boolean | null = null;
export async function ttsStatus(): Promise<TtsStatus | null> {
  if (!isTauri()) return null;
  const s = await invoke<TtsStatus>('tts_status');
  engineInstalled = s.installed;
  return s;
}

export async function setupEngine(onProgress: (p: TtsProgress) => void): Promise<void> {
  const { listen } = await import('@tauri-apps/api/event');
  const un = await listen<TtsProgress>('tts-progress', (e) => onProgress(e.payload));
  try { await invoke('tts_setup'); engineInstalled = true; } finally { un(); }
}
export async function deleteEngine(): Promise<void> { await invoke('tts_delete'); engineInstalled = false; }
export async function clearNativeCache(): Promise<void> { await invoke('audio_clear_native'); }
/** The server asked the app to wait `seconds` before it downloads more. */
export class SlowDown extends Error {
  constructor(message: string, readonly seconds: number) { super(message); this.name = 'SlowDown'; }
}

/** Shape of `FetchError` in src-tauri/src/net.rs. */
interface FetchError { message: string; retryAfter: number | null }
const isFetchError = (e: unknown): e is FetchError => typeof e === 'object' && e !== null && 'retryAfter' in e;

async function fetchNative(url: string, cacheOnly: boolean): Promise<{ base64: string; mime: string } | null> {
  try {
    return await invoke('audio_fetch', { url, cacheOnly });
  } catch (e) {
    if (!isFetchError(e)) throw e;
    throw e.retryAfter === null ? new Error(e.message) : new SlowDown(e.message, e.retryAfter);
  }
}
export async function cacheNative(url: string): Promise<void> { await fetchNative(url, true); }

/** Thrown by play() when a newer play() call superseded it. Not an error to show the user. */
export class PlayCancelled extends Error {
  constructor() { super('Playback was superseded by a newer request'); this.name = 'PlayCancelled'; }
}

/** Incremented by every play(); a request whose id no longer matches is stale and must stop. */
let reqId = 0;
let current: { audio: HTMLAudioElement; url: string } | null = null;

function disposeCurrent(): void {
  const c = current;
  current = null;
  if (!c) return;
  c.audio.onended = null;
  c.audio.onerror = null;
  try { c.audio.pause(); } catch { /* ignore */ }
  URL.revokeObjectURL(c.url);
}

function stopAll(): void {
  disposeCurrent();
  if (ttsSupported()) speechSynthesis.cancel();
}

/** Stops whatever is playing and makes a play() that is still loading give up (it rejects with PlayCancelled). */
export function stopPlayback(): void {
  reqId++;
  stopAll();
}

/** How often an OS voice is checked for having finished (speechSynthesis has no promise). */
const SPEECH_POLL_MS = 150;
/** Longest an OS voice is waited on when the caller gives no estimate; some engines never clear `speaking`. */
const SPEECH_MAX_WAIT_MS = 60_000;

/**
 * Resolves once the sound that the last play() started has finished, or was stopped or replaced. play() itself
 * resolves as soon as playback starts, so this is what a caller awaits to play several things one after another.
 * An OS voice is waited on for at most `maxSpeechMs`, then this resolves anyway.
 */
export function playbackFinished(maxSpeechMs = SPEECH_MAX_WAIT_MS): Promise<void> {
  const c = current;
  if (c && !c.audio.paused && !c.audio.ended) {
    return new Promise((resolve) => {
      const done = () => {
        for (const ev of ['ended', 'pause', 'error', 'emptied'] as const) c.audio.removeEventListener(ev, done);
        resolve();
      };
      for (const ev of ['ended', 'pause', 'error', 'emptied'] as const) c.audio.addEventListener(ev, done);
    });
  }
  if (!ttsSupported()) return Promise.resolve();
  return new Promise((resolve) => {
    let waited = 0;
    const check = () => {
      if ((speechSynthesis.speaking || speechSynthesis.pending) && waited < maxSpeechMs) {
        waited += SPEECH_POLL_MS;
        window.setTimeout(check, SPEECH_POLL_MS);
      } else resolve();
    };
    check();
  });
}

async function playBase64(b64: string, mime: string, rate: number): Promise<void> {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  disposeCurrent();
  const audio = new Audio(url);
  audio.playbackRate = rate;
  const entry = { audio, url };
  current = entry;
  const release = () => {
    audio.onended = null;
    audio.onerror = null;
    URL.revokeObjectURL(url);
    if (current === entry) current = null;
  };
  audio.onended = release;
  audio.onerror = release;
  try {
    await audio.play();
  } catch (e) {
    release();
    throw e;
  }
}

function speakSystem(text: string, locale: string, rate: number) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = rate;
  const v = getVoice(locale);
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

export interface PlayRequest {
  /** What to pronounce (kana reading for Japanese words, so kanji are read correctly). */
  text: string;
  /** Surface form used to look up native recordings (defaults to text). */
  key?: string;
  lang: string;
  locale: string;
  rate?: number;
}

export interface PlayContext {
  settings: Pick<Settings, 'audioSource' | 'voices'>;
  /** The recording index of the active language, loaded on first use (see languages/index.ts). */
  native: () => Promise<Record<string, NativeRecording[]>>;
}

/** Plays audio and returns which source was used (or throws if none could play). */
export async function play(req: PlayRequest, ctx: PlayContext): Promise<AudioSource> {
  const id = ++reqId;
  stopAll(); // a new request always silences the previous one first
  const stale = () => id !== reqId;
  const rate = req.rate ?? 1;
  // Only needed for the native-recording lookup, so a failed load just means "no recording".
  const native = await ctx.native().catch(() => ({} as Record<string, NativeRecording[]>));
  if (stale()) throw new PlayCancelled();
  const recs = native[req.key ?? req.text] ?? native[req.text];
  if (isTauri() && engineInstalled === null) {
    await ttsStatus().catch(() => null);
    if (stale()) throw new PlayCancelled();
  }
  const chain = chooseSource({
    setting: ctx.settings.audioSource,
    hasNative: isTauri() && !!recs?.length,
    engineInstalled: isTauri() && !!engineInstalled,
    systemVoice: ttsSupported() && !!getVoice(req.locale),
  });
  let lastErr: unknown = null;
  for (const src of chain) {
    try {
      if (src === 'native') {
        const r = await fetchNative(recs![0].url, false);
        if (stale()) throw new PlayCancelled();
        if (!r) throw new Error('The recording could not be loaded.');
        await playBase64(r.base64, r.mime, rate);
      } else if (src === 'engine') {
        const voice = ctx.settings.voices[req.lang as 'ja' | 'ko'] ?? 0;
        // Slow playback is synthesized slower rather than time-stretched.
        const b64 = await invoke<string>('tts_speak', { text: req.text, lang: req.lang, voice, speed: rate });
        if (stale()) throw new PlayCancelled();
        await playBase64(b64, 'audio/wav', 1);
      } else if (src === 'system') {
        speakSystem(req.text, req.locale, rate * 0.9);
      } else {
        throw new Error('No audio available: download the offline voice in Settings → Audio.');
      }
      if (stale()) throw new PlayCancelled(); // e.g. play() was aborted because a newer one paused it
      return src;
    } catch (e) {
      if (e instanceof PlayCancelled || stale()) throw new PlayCancelled();
      lastErr = e;
    }
  }
  throw lastErr;
}
