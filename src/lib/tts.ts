/** Speaking entry point used by the UI. Voice lookup lives in voices.ts, playback in audio.ts. */
import { play, PlayCancelled, type PlayContext } from './audio';

export { getVoice, ttsSupported, waitForVoice } from './voices';

let currentLocale = 'ja-JP';
let currentLang = 'ja';
let ctx: PlayContext | null = null;
/** The app sets the active language and audio settings here. */
export function setAudioContext(lang: string, locale: string, c: PlayContext) { currentLang = lang; currentLocale = locale; ctx = c; }

/**
 * Play `text` with the best available source (native recording → offline voice → OS voice).
 * `key` is the written form used to find a native recording (e.g. 食べる while text is たべる).
 */
export function speak(text: string, rate = 1, key?: string): void {
  if (!ctx) return;
  play({ text, key, lang: currentLang, locale: currentLocale, rate }, ctx)
    .catch((e) => {
      if (e instanceof PlayCancelled) return; // superseded by a newer request
      window.dispatchEvent(new CustomEvent('audio-error', { detail: String(e?.message ?? e) }));
    });
}
