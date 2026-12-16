import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { exampleSentences, sentenceTarget } from '../../lib/sentences';
import { VoiceCheck } from '../../components/VoiceCheck';
import { ArrowsClockwise, ChatText } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { MotionButton } from '../../components/motion';
import { usePronunciationCheck } from '../pronunciation/usePronunciationCheck';
import { PronCheckPanel } from '../pronunciation/PronParts';
import { ShadowTarget } from './ShadowTarget';
import { useStopAudioOnLeave } from '../../lib/useStopAudioOnLeave';

/** State updater that picks a new random position (called by React, not during render). */
const randomPick = () => Math.random();

/**
 * Shadowing: listen to an example sentence, say it straight back, and get the same sound-by-sound score as
 * Pronunciation practice. Sentences are the vocabulary examples at the learner's level plus the grammar examples.
 */
export function ShadowingPage() {
  const { state, nav } = useApp();
  const { lang } = useLang();
  useStopAudioOnLeave();
  const pool = useMemo(() => exampleSentences(lang, lang.vocabFor(state.settings.level)), [lang, state.settings.level]);
  /** Random position in [0, 1) that selects the sentence; changed only by "Another sentence". */
  const [pick, setPick] = useState(Math.random);
  const sentence = pool[Math.min(pool.length - 1, Math.floor(pick * pool.length))];
  const target = useMemo(() => (sentence ? sentenceTarget(sentence) : null), [sentence]);
  const check = usePronunciationCheck();

  if (!target) {
    return (
      <section>
        <PageHeader title="Shadowing" />
        <div className="card">
          <EmptyState icon={<ChatText />} title="No sentences at this level yet"
            actions={<MotionButton className="btn" onClick={() => nav('pronunciation')}>Practice single words</MotionButton>}>
            Shadowing uses the example sentences of your level. Try Pronunciation practice with single words, or pick another level in Settings.
          </EmptyState>
        </div>
      </section>
    );
  }

  const another = () => { setPick(randomPick); check.clearResult(); };

  return (
    <section>
      <PageHeader title="Shadowing" sub="Listen to a sentence, then say it straight away. Copy the rhythm and the melody, not just the sounds." />
      <VoiceCheck />
      <ShadowTarget target={target} recording={check.recording} actions={
        <MotionButton className="btn ghost" onClick={another} disabled={check.recording || check.busy}><ArrowsClockwise />Another sentence</MotionButton>
      } />
      <PronCheckPanel check={check} target={target}
        idleHint="Listen first, then press Record and say the sentence. Press Stop when you finish."
        recordingHint="Recording. Say the sentence, then press Stop." />
    </section>
  );
}
