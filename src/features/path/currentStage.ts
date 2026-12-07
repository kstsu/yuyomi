import type { AppState, LangProgress } from '../../lib/types';
import type { PathStage } from '../../languages/types';

/** First stage that is less than 90% complete. */
export function currentStage(path: PathStage[], p: LangProgress, s: AppState): PathStage {
  return path.find((st) => { const x = st.progress(p, s); return x.value < x.max * 0.9; }) ?? path[path.length - 1];
}
