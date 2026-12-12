import { useEffect } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dayKey } from '../../lib/dates';
import { evaluateMilestones, knownDates, longestStreak, recordMilestones } from '../../lib/milestones';

/**
 * Saves the day each milestone was first seen, wherever the learner is in the app. Nothing is written for a
 * language that has no saved progress yet, and nothing when nothing changed.
 */
export function useMilestoneRecorder(): void {
  const { state } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const hasProgress = !!state.progress[lang.id];
  useEffect(() => {
    if (!hasProgress) return;
    const milestones = evaluateMilestones(lang.progressFacts(progress), longestStreak(progress));
    const next = recordMilestones(progress.milestones, milestones, knownDates(progress), dayKey());
    if (next !== progress.milestones) updateProgress((p) => (p.milestones === progress.milestones ? { ...p, milestones: next } : p));
  }, [hasProgress, lang, progress, updateProgress]);
}
