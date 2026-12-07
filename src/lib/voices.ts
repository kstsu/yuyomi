/** Text-to-speech via the OS voices (Web Speech API). Locale e.g. "ja-JP", "ko-KR". */
const cache = new Map<string, SpeechSynthesisVoice | null>();

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function getVoice(locale: string): SpeechSynthesisVoice | null {
  if (!ttsSupported()) return null;
  const hit = cache.get(locale);
  if (hit) return hit;
  const voices = speechSynthesis.getVoices();
  const prefix = locale.slice(0, 2).toLowerCase();
  const v = voices.find((x) => x.lang === locale) ?? voices.find((x) => x.lang.toLowerCase().startsWith(prefix)) ?? null;
  if (v) cache.set(locale, v);
  return v;
}

/** Voices load asynchronously; resolve once they are available (or after a timeout). */
export function waitForVoice(locale: string, timeoutMs = 2000): Promise<SpeechSynthesisVoice | null> {
  if (!ttsSupported()) return Promise.resolve(null);
  if (speechSynthesis.getVoices().length) return Promise.resolve(getVoice(locale));
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(getVoice(locale)); } };
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, timeoutMs);
  });
}

import type { PlayContext } from './audio';

let currentLocale = 'ja-JP';
let currentLang = 'ja';
let ctx: PlayContext | null = null;
/** The app sets the active language and audio settings here. */
export function setTtsLocale(locale: string) { currentLocale = locale; }
export function setAudioContext(lang: string, locale: string, c: PlayContext) { currentLang = lang; currentLocale = locale; ctx = c; }

/**
 * Play `text` with the best available source (native recording → offline voice → OS voice).
 * `key` is the written form used to find a native recording (e.g. 食べる while text is たべる).
 */
export function speak(text: string, rate = 1, key?: string): void {
  if (!ctx) return;
  import('./audio').then(({ play }) => play({ text, key, lang: currentLang, locale: currentLocale, rate }, ctx!))
    .catch((e) => window.dispatchEvent(new CustomEvent('audio-error', { detail: String(e?.message ?? e) })));
}
