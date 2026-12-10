import type { ReactNode } from 'react';
import { speak } from '../../lib/tts';
import { CheckCircle, Play, XCircle } from '../../components/icons';
import { JpText } from '../../components/common';
import { MotionButton, Reveal } from '../../components/motion';
import type { ListenItem } from './quiz';

/** Speaks a listening item; the written form finds a native recording. */
export const playItem = (item: ListenItem, rate = 1) => speak(item.audio, rate, item.display);

/** Play and Play slowly. `onPlay` runs first (e.g. to note that the user has interacted). */
export function PlayButtons({ item, onPlay, autoFocus = false }: { item: ListenItem; onPlay?: () => void; autoFocus?: boolean }) {
  return (
    <div className="play-row">
      <MotionButton className="btn primary large" onClick={() => { onPlay?.(); playItem(item); }} autoFocus={autoFocus} aria-label="Play audio"><Play />Play</MotionButton>
      <MotionButton className="btn large" onClick={() => { onPlay?.(); playItem(item, 0.7); }}>Play slowly</MotionButton>
    </div>
  );
}

/** Answer buttons; once answered they lock and the right one is marked. */
export function ChoiceOptions({ options, answer, answered, onPick }: { options: string[]; answer: string; answered: boolean; onPick: (option: string) => void }) {
  return (
    <div className="options vertical">
      {options.map((o) => (
        <MotionButton key={o} className={`btn option ${answered && o === answer ? 'right' : ''}`} disabled={answered} onClick={() => onPick(o)}>{o}</MotionButton>
      ))}
    </div>
  );
}

/** Right or wrong, then the item written out with its meaning. `children` holds the next action. */
export function ListenFeedback({ item, ok, children }: { item: ListenItem; ok: boolean; children?: ReactNode }) {
  return (
    <Reveal role="status">
      <p className={`feedback ${ok ? 'ok' : 'bad'}`}>{ok ? <><CheckCircle />Correct</> : <><XCircle />Not quite. Here is the answer:</>}</p>
      <p><JpText w={item.display} r={item.reading} size="lg" /></p>
      <p className="muted">{item.answer}</p>
      {children}
    </Reveal>
  );
}
