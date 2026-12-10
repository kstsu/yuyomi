import { STEP_LABEL, estimateMinutes, hasProgress, planCards, type SessionState } from './session';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface PanelCopy {
  /** The main button's label. */
  button: string;
  /** One line under the button: how long, and what is in it. */
  hint: string;
  /** A calm line above the button, when there is something to say first ("all caught up"). */
  lead?: string;
  /** What the button opens: the session, or (when today is done and nothing waits) shadowing as a suggestion. */
  action: 'session' | 'shadowing';
}

/**
 * What the Study now block on Today says, from today's queue and the remembered session (if any).
 * Continue an unfinished session; after a finished one, offer another round only when cards are waiting.
 */
export function panelCopy(due: number, fresh: number, remembered: SessionState | null): PanelCopy {
  const plan = planCards(Array(due).fill(''), Array(fresh).fill(''));
  const cards = plan.due.length + plan.newCards.length;
  const what = [
    plan.due.length ? plural(plan.due.length, 'review') : '',
    plan.newCards.length ? plural(plan.newCards.length, 'new card') : '',
    'a listening question',
    'a sentence to say',
  ].filter(Boolean);
  const contents = `${what.slice(0, -1).join(', ')} and ${what[what.length - 1]}`;
  const time = `About ${plural(estimateMinutes(cards), 'minute')}`;

  if (remembered && remembered.step !== 'summary' && hasProgress(remembered)) {
    return { button: 'Continue session', hint: `You stopped at ${STEP_LABEL[remembered.step].toLowerCase()}. Everything so far is saved.`, action: 'session' };
  }
  if (remembered?.step === 'summary') {
    return cards
      ? { button: 'Study a little more', lead: 'Today\'s session is done. Nice work.', hint: `${plural(cards, 'more card is', 'more cards are')} ready if you want them.`, action: 'session' }
      : { button: 'Try shadowing', lead: 'Today\'s session is done. Nice work.', hint: 'Come back tomorrow for new cards, or listen and repeat a few sentences for fun.', action: 'shadowing' };
  }
  if (!cards) {
    return { button: 'Study now', lead: 'You are all caught up on cards today.', hint: `${time}: ${contents}.`, action: 'session' };
  }
  return { button: 'Study now', hint: `${time}: ${contents}.`, action: 'session' };
}
