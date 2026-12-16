import { useEffect } from 'react';
import { stopPlayback } from './tts';

/**
 * Stops any sentence or word still playing when the page is left, so audio never carries on over another page.
 * Relies on PageTransition's AnimatePresence mode="wait": the old page unmounts before the new one mounts.
 */
export function useStopAudioOnLeave(): void {
  useEffect(() => stopPlayback, []);
}
