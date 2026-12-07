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

let currentLocale = 'ja-JP';
/** The app sets this when the active language changes. */
export function setTtsLocale(locale: string) { currentLocale = locale; }

export function speak(text: string, rate = 0.9, locale = currentLocale): void {
  if (!ttsSupported()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = rate;
  const v = getVoice(locale);
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
