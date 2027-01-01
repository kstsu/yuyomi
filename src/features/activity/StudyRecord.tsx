import { useApp } from '../../lib/store';
import type { DayActivity } from '../../lib/types';
import { Heatmap } from './Heatmap';

export function StudyRecord({ activity, end, onSelect }: { activity: Record<string, DayActivity>; end?: Date; onSelect?: (key: string) => void }) {
  const { state } = useApp();
  return <Heatmap activity={activity} end={end} onSelect={onSelect} variant={state.settings.heatmapStyle} lang={state.settings.language} />;
}
