import type { ReactNode } from 'react';
import './shadowing.css';
import { useApp, useLang, type PronTarget } from '../../lib/store';
import { SpeakerHigh } from '../../components/icons';
import { NativeCredit } from '../../components/common';
import { MotionButton } from '../../components/motion';
import { playTarget } from '../pronunciation/PronParts';

/** A sentence with its reading and romanization under it, following the reading-aid settings. */
export function SentenceText({ text, reading }: { text: string; reading: string }) {
  const { state } = useApp();
  const { lang } = useLang();
  const { showFurigana, showRomaji } = state.settings;
  return (
    <div className="sentence">
      <p className="sentence-text jp" lang={lang.id}>{text}</p>
      {showFurigana && reading !== text && <p className="sentence-reading jp" lang={lang.id}>{reading}</p>}
      {showRomaji && <p className="sentence-romaji" lang="en">{lang.romanize(reading)}</p>}
    </div>
  );
}

/** The sentence to shadow, its meaning, and Listen / Listen slowly. `actions` adds buttons to that row. While `recording`, Listen is off so the microphone does not hear it. */
export function ShadowTarget({ target, label = 'Listen, then say it straight away', actions, recording = false }: { target: PronTarget; label?: string; actions?: ReactNode; recording?: boolean }) {
  return (
    <div className="card raised pron-target shadow-target">
      <p className="say">{label}</p>
      <SentenceText text={target.text} reading={target.reading} />
      {target.meaning && <p className="muted">{target.meaning}</p>}
      <NativeCredit k={target.text} />
      <div className="row">
        <MotionButton className="btn" onClick={() => playTarget(target)} disabled={recording}><SpeakerHigh />Listen</MotionButton>
        <MotionButton className="btn" onClick={() => playTarget(target, 0.7)} disabled={recording}>Listen slowly</MotionButton>
        {actions}
      </div>
    </div>
  );
}
