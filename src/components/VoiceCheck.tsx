import { useEffect, useState } from 'react';
import { useLang } from '../lib/store';
import { waitForVoice } from '../lib/tts';

/** Warns when the OS has no TTS voice for the active language, with install instructions. */
export function VoiceCheck() {
  const { lang } = useLang();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    waitForVoice(lang.ttsLocale).then((v) => alive && setMissing(!v));
    return () => { alive = false; };
  }, [lang.ttsLocale]);
  if (!missing) return null;
  return <div className="banner warn" role="alert">{lang.voiceHelp}</div>;
}
