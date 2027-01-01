import { plural } from '../../lib/plural';
import { cardsWaiting } from '../flashcards/queue';
import { STEP_LABEL, estimateMinutes, hasProgress, planCards, type SessionState } from './session';

export interface PanelCopy {
  title: string;
  lines: string[];
  /** The main button's label. */
  button: string;
  /** What the button opens: the session, or (when today is done and nothing waits) shadowing as a suggestion. */
  action: 'session' | 'shadowing';
}

export function panelCopy(due: number, fresh: number, remembered: SessionState | null): PanelCopy {
  const plan = planCards(Array(due).fill(''), Array(fresh).fill(''));
  const cards = plan.due.length + plan.newCards.length;
  const time = `About ${plural(estimateMinutes(cards), 'minute')}`;

  if (remembered && remembered.step !== 'summary' && hasProgress(remembered)) {
    return {
      title: 'Pick up where you left off', button: 'Continue session', action: 'session',
      lines: [`You stopped at ${STEP_LABEL[remembered.step].toLowerCase()}. Everything so far is saved.`],
    };
  }
  if (remembered?.step === 'summary') {
    return cards
      ? { title: 'Done for today', lines: [`Nice work. ${plural(cards, 'more card is', 'more cards are')} ready if you want them.`], button: 'Study a little more', action: 'session' }
      : { title: 'Done for today', lines: ['Nice work. Come back tomorrow for new cards,', 'or listen and repeat a few sentences for fun.'], button: 'Try shadowing', action: 'shadowing' };
  }
  const practice = 'One listening question and a sentence to say';
  if (!cards) return { title: 'All caught up', lines: [`No cards are waiting. ${time}:`, practice.replace('One', 'one')], button: 'Study now', action: 'session' };
  return { title: time, lines: [cardsWaiting(plan.due.length, plan.newCards.length), practice], button: 'Study now', action: 'session' };
}
