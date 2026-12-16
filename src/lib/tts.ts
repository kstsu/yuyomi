/** Speaking entry point used by the UI. Voice lookup lives in voices.ts, playback in audio.ts. */
import { play, playbackFinished, PlayCancelled, type PlayContext } from './audio';

export { PlayCancelled, stopPlayback } from './audio';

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

/**
 * Plays `text` like speak(), but lets the caller follow along: resolves when the sound has finished, rejects with
 * the reason when nothing could play (no voice installed, for example), and with PlayCancelled when a newer sound or
 * stopPlayback() replaced it. Nothing is reported to the global audio banner; the caller shows its own message.
 */
export async function speakAndWait(text: string, key?: string, rate = 1): Promise<void> {
  if (!ctx) throw new Error('Audio is not ready yet. Try again in a moment.');
  await play({ text, key, lang: currentLang, locale: currentLocale, rate }, ctx);
  // Bound for an OS voice that never clears `speaking`: a base plus time per character, scaled by speed.
  await playbackFinished(10_000 + (text.length * 700) / Math.max(rate, 0.25));
}
