/** Speaking in the mini window: the app's audio pipeline (native recording → offline voice → OS voice). */
import { play, PlayCancelled, type PlayContext } from '../lib/audio';
import type { LangId, NativeRecording } from '../lib/types';
import type { MiniSettings } from '../lib/miniProtocol';

const LOCALES: Record<LangId, string> = { ja: 'ja-JP', ko: 'ko-KR' };
const DEFAULTS: PlayContext['settings'] = { audioSource: 'auto', voices: {} };

type Index = Record<string, NativeRecording[]>;
const indexLoaders: Record<LangId, () => Promise<Index>> = {
  ja: () => import('../data/ja/audio.json').then((m) => m.default as Index),
  ko: () => import('../data/ko/audio.json').then((m) => m.default as Index),
};
const indexes: Partial<Record<LangId, Promise<Index>>> = {};

let settings: PlayContext['settings'] = DEFAULTS;
let locales: Partial<Record<LangId, string>> = {};

/** Uses the app's audio settings once the main window has sent them (until then: the defaults). */
export function configureSpeech(s: MiniSettings, lang: LangId, locale: string): void {
  settings = { audioSource: s.audioSource, voices: s.voices };
  locales = { ...locales, [lang]: locale };
}

/** Plays `text`; resolves with an error message for the user, or null when it played (or was superseded). */
export async function say(lang: LangId, text: string, key?: string): Promise<string | null> {
  const native = () => (indexes[lang] ??= indexLoaders[lang]().catch((e) => { delete indexes[lang]; throw e; }));
  try {
    await play({ text, key, lang, locale: locales[lang] ?? LOCALES[lang] }, { settings, native });
    return null;
  } catch (e) {
    if (e instanceof PlayCancelled) return null;
    return e instanceof Error ? e.message : String(e);
  }
}
