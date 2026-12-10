import { isTauri } from './env';
import { ttsStatus } from './audio';
import { waitForVoice } from './voices';

/**
 * Which audio sources can speak right now, without playing anything. Shared by the voice banner on audio pages and
 * by Study now, which skips its listening step when nothing can speak.
 * engine: the offline voice is installed, can be downloaded, cannot run on this system, or this is a web browser.
 * systemVoice: an operating-system voice exists for the language (null: not checked because the engine is installed).
 */
export interface AudioProbe {
  engine: 'installed' | 'missing' | 'unsupported' | 'web';
  systemVoice: boolean | null;
}

export async function probeAudio(locale: string): Promise<AudioProbe> {
  let engine: AudioProbe['engine'] = 'web';
  if (isTauri()) {
    try {
      const s = await ttsStatus();
      engine = !s ? 'web' : !s.supported ? 'unsupported' : s.installed ? 'installed' : 'missing';
    } catch (e) {
      // The status call failing is treated like a missing engine: offering the download is the useful next step.
      console.error('Could not read the voice engine status', e);
      engine = 'missing';
    }
  }
  if (engine === 'installed') return { engine, systemVoice: null };
  return { engine, systemVoice: !!(await waitForVoice(locale)) };
}

/** What the voice banner should say: nothing, "get the offline voice", or how to add a system voice. */
export function voiceNotice(p: AudioProbe): 'ok' | 'needEngine' | 'needVoice' {
  if (p.engine === 'installed') return 'ok';
  if (p.engine === 'missing') return 'needEngine';
  return p.systemVoice ? 'ok' : 'needVoice';
}

/** True when some source can speak any text (native recordings exist only for some words, so they don't count). */
export function canSpeak(p: AudioProbe): boolean {
  return p.engine === 'installed' || p.systemVoice === true;
}
