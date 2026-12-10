import { useMemo } from 'react';
import { Check } from '../../components/icons';
import { ProgressBar } from '../../components/common';
import { useLang } from '../../lib/store';
import { evaluateMilestones, longestStreak, milestoneView } from '../../lib/milestones';
import { parseDayKey } from '../../lib/dates';

const earnedOn = (day: string) => (day ? `Earned ${parseDayKey(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Earned');

/** Record > Milestones: what you have reached (with the day), and the next one or two with how far along you are. */
export function Milestones() {
  const { lang, progress } = useLang();
  const view = useMemo(
    () => milestoneView(progress.milestones, evaluateMilestones(lang.progressFacts(progress), longestStreak(progress))),
    [lang, progress],
  );
  return (
    <div className="card milestones">
      <h2>Milestones</h2>
      {view.earned.length === 0 && <p className="muted">Your first milestone is not far off.</p>}
      {view.earned.length > 0 && (
        <ul className="milestone-list">
          {view.earned.map((m) => (
            <li key={m.id} className="milestone earned">
              <Check className="milestone-mark" />
              <span>{m.title}</span>
              <span className="muted small">{earnedOn(m.date)}</span>
            </li>
          ))}
        </ul>
      )}
      {view.next.length > 0 && (
        <ul className="milestone-list next">
          {view.next.map((m) => (
            <li key={m.id} className="milestone">
              <span className="milestone-title">{m.title}</span>
              <span className="muted small num">{m.value} of {m.max}</span>
              <ProgressBar value={m.value} max={m.max} label={m.title} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
