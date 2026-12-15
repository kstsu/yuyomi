import { useMemo, useState } from 'react';
import { useApp, useLang, type PronTarget } from '../../lib/store';
import { VoiceCheck } from '../../components/VoiceCheck';
import { ArrowsClockwise, SpeakerHigh } from '../../components/icons';
import { JpText, NativeCredit, PageHeader } from '../../components/common';
import { MotionButton } from '../../components/motion';
import { usePronunciationCheck } from './usePronunciationCheck';
import { PronCheckPanel, playTarget } from './PronParts';

export function PronunciationPage() {
  const { state, params } = useApp();
  const { lang } = useLang();
  const pool = useMemo<PronTarget[]>(() => [
    ...lang.pronunciationPool(),
    ...lang.vocabFor(state.settings.level).slice(0, 300).map((v) => ({ text: v.w, reading: v.r, meaning: v.m, alternatives: [v.w] })),
  ], [lang, state.settings.level]);
  // The target is the word picked with "Another word", else the one passed by navigation, else the first of the pool.
  // A new navigation target or a new pool (level/language change) discards the pick (state adjusted during render).
  const [picked, setPicked] = useState<PronTarget | null>(null);
  const [seen, setSeen] = useState({ nav: params.target, pool });
  if (seen.nav !== params.target || seen.pool !== pool) { setSeen({ nav: params.target, pool }); setPicked(null); }
  const target: PronTarget = picked ?? params.target ?? pool[0];
  const check = usePronunciationCheck();

  const random = () => { setPicked(pool[Math.floor(Math.random() * pool.length)]); check.clearResult(); };

  return (
    <section>
      <PageHeader title="Pronunciation practice" sub="Listen to a native speaker, record yourself, and see which sounds matched." />
      <VoiceCheck />
      <div className="card raised pron-target">
        <p className="say">Say this</p>
        <div lang={lang.id}><JpText w={target.text} r={target.reading} size="xl" /></div>
        {target.meaning && <p className="muted">{target.meaning}</p>}
        <NativeCredit k={target.text} />
        <div className="row">
          <MotionButton className="btn" onClick={() => playTarget(target)} disabled={check.recording}><SpeakerHigh />Listen</MotionButton>
          <MotionButton className="btn" onClick={() => playTarget(target, 0.7)} disabled={check.recording}>Listen slowly</MotionButton>
          <MotionButton className="btn ghost" onClick={random} disabled={check.recording || check.busy}><ArrowsClockwise />Another word</MotionButton>
        </div>
      </div>
      <PronCheckPanel check={check} target={target}
        idleHint="Press Record, say the word, then press Stop." recordingHint="Recording. Say the word, then press Stop." />
    </section>
  );
}
