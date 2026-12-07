import { useApp } from '../../lib/store';
import type { DayActivity } from '../../lib/types';
import { Heatmap } from './Heatmap';

/** The year of study, drawn in the style chosen in Settings > Appearance. */
export function StudyRecord({ activity, end, onSelect }: { activity: Record<string, DayActivity>; end?: Date; onSelect?: (key: string) => void }) {
  useApp();
  return <Heatmap activity={activity} end={end} onSelect={onSelect} />;
}
