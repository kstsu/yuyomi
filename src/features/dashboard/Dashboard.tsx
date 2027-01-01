import { ArrowRight, TrendUp } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { dayKey } from '../../lib/dates';
import { useStudyCounts } from '../flashcards/queue';
import { isLearned } from '../../lib/srs';
import { MotionButton } from '../../components/motion';
import { StudyNowPanel } from '../session/StudyNowPanel';
import { panelCopy } from '../session/panelCopy';
import { sessionKey, useRememberedSession } from '../session/sessionMemory';

/**
 * Today: today's session in the middle and nothing else to decide. Under it, quietly: a level up when the learner is
 * ready for one, how far today's goal is once it has started, and the learning path. Totals and the streak are on Record.
 */
export function Dashboard() {
  const { state, nav, update } = useApp();
  const { lang, progress } = useLang();
  const today = progress.activity[dayKey()];
  const queue = useStudyCounts();
  const minutes = Math.floor((today?.seconds ?? 0) / 60);
  const reviews = today?.reviews ?? 0;
  const { dailyGoalMinutes, dailyGoalReviews } = state.settings;

  // Level-up suggestion: most of the current level's vocabulary learned.
  const levelIdx = lang.levels.findIndex((l) => l.id === state.settings.level);
  const nextLevel = lang.levels[levelIdx + 1];
  const levelVocab = lang.vocabFor(state.settings.level);
  const learned = levelVocab.filter((v) => isLearned(progress.cards[lang.vocabCardId(v)])).length;
  const suggest = nextLevel && levelVocab.length > 0 && learned >= levelVocab.length * 0.6;

  // One primary action: today's session (cards, a listening question, a sentence to say), see features/session.
  const remembered = useRememberedSession(sessionKey(lang.id, dayKey()));
  const studyNow = panelCopy(queue.due, queue.fresh, remembered);
  const goalMet = reviews >= dailyGoalReviews || minutes >= dailyGoalMinutes;

  return (
    <section className="today">
      <StudyNowPanel copy={studyNow} onOpen={(to) => nav(to === 'session' ? 'study-now' : 'shadowing')} />
      <div className="today-foot">
        {suggest && (
          <p className="quiet-line">
            <TrendUp />
            <span>You know {learned} of the {levelVocab.length} words at this level, so you are ready for <b>{nextLevel.label}</b>.</span>
            <MotionButton className="btn small" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, level: nextLevel.id, showRomaji: nextLevel.showRomanization, showFurigana: nextLevel.showReadingAid } }))}>Move up a level</MotionButton>
          </p>
        )}
        {(reviews > 0 || minutes > 0) && (
          <p className="today-goal">{goalMet ? 'Daily goal met' : `${minutes} of ${dailyGoalMinutes} minutes and ${reviews} of ${dailyGoalReviews} answers today`}</p>
        )}
        <MotionButton className="btn ghost ink" onClick={() => nav('path')}>Learning path<ArrowRight /></MotionButton>
      </div>
    </section>
  );
}
