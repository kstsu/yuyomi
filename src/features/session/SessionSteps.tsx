import { Check } from '../../components/icons';
import { STEPS, STEP_LABEL, stepStatus, type SessionState, type StepStatus } from './session';
import { cardsLeft } from '../flashcards/review';

const STATUS_TEXT: Record<StepStatus, string> = { done: 'done', skipped: 'skipped', current: 'now', todo: 'next' };

/** The session's three parts in a quiet row: which are done or skipped, and where the learner is now. */
export function SessionSteps({ session }: { session: SessionState }) {
  return (
    <ol className="session-steps" aria-label="Session progress">
      {(session.cardsOnly ? STEPS.slice(0, 1) : STEPS).map((step) => {
        const status = stepStatus(session, step);
        const extra = step === 'cards' && status === 'current' ? `, ${cardsLeft(session.run)} left` : '';
        return (
          <li key={step} className={`session-step-item ${status}`} aria-current={status === 'current' ? 'step' : undefined}>
            {status === 'done' && <Check />}
            <span>{STEP_LABEL[step]}</span>
            <span className="sr-only">: {STATUS_TEXT[status]}{extra}</span>
            {status === 'skipped' && <span className="session-step-note" aria-hidden="true">skipped</span>}
          </li>
        );
      })}
    </ol>
  );
}
