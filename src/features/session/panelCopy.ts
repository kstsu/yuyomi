import { STEP_LABEL, estimateMinutes, hasProgress, planCards, type SessionState } from './session';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface PanelCopy {
  /** The large line on Today. */
  title: string;
  /** One or two short lines under it: what is in the session, or where it stopped. */
  lines: string[];
  /** The main button's label. */
  button: string;
  /** What the button opens: the session, or (when today is done and nothing waits) shadowing as a suggestion. */
  action: 'session' | 'shadowing';
}

/**
 * What Today says, from today's queue and the remembered session (if any).
 * Continue an unfinished session; after a finished one, offer another round only when cards are waiting.
 */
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
  const what = [
    plan.due.length ? plural(plan.due.length, 'review') : '',
    plan.newCards.length ? plural(plan.newCards.length, 'new card') : '',
  ].filter(Boolean).join(' and ');
  return { title: time, lines: [what, practice], button: 'Study now', action: 'session' };
}
