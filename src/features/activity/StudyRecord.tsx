import { useApp } from '../../lib/store';
import type { DayActivity } from '../../lib/types';
import { Heatmap } from './Heatmap';

/** The year of study, drawn as squares or stamps (Settings > Appearance > Study record). */
export function StudyRecord({ activity, end, onSelect }: { activity: Record<string, DayActivity>; end?: Date; onSelect?: (key: string) => void }) {
  const { state } = useApp();
  return <Heatmap activity={activity} end={end} onSelect={onSelect} variant={state.settings.heatmapStyle} lang={state.settings.language} />;
}
