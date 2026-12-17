import { useEffect } from 'react';
import { stopPlayback } from './tts';

/** Stops any sentence or word still playing when the page or the language changes, so audio never carries on over another page. */
export function useStopAudioOnPageChange(lang: string, page: string): void {
  useEffect(() => stopPlayback, [lang, page]);
}
