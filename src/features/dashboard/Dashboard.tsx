import { ArrowRight, Cards, CheckCircle, Fire, Path, TrendUp } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { PageHeader, Ring } from '../../components/common';
import { Heatmap } from '../activity/Heatmap';
import { computeStreak } from '../../lib/activity';
import { dayKey } from '../../lib/dates';
import { currentStage } from '../path/currentStage';
import { StatsRow } from './StatsRow';
import { useStudyQueue } from '../flashcards/queue';
import { isLearned } from '../../lib/srs';
import { MotionButton } from '../../components/motion';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Dashboard() {
  const { state, nav, update } = useApp();
  const { lang, progress } = useLang();
  const today = progress.activity[dayKey()];
  const streak = computeStreak(progress.activity);
  const stage = currentStage(lang.path, progress, state);
  const queue = useStudyQueue('all');
  const minutes = Math.floor((today?.seconds ?? 0) / 60);
  const cardsToDo = queue.due.length + queue.newCards.length;

  // Level-up suggestion: most of the current level's vocabulary learned and the path stages done.
  const levelIdx = lang.levels.findIndex((l) => l.id === state.settings.level);
  const nextLevel = lang.levels[levelIdx + 1];
  const levelVocab = lang.vocabFor(state.settings.level);
  const learned = levelVocab.filter((v) => isLearned(progress.cards[lang.vocabCardId(v)])).length;
  const suggest = nextLevel && levelVocab.length > 0 && learned >= levelVocab.length * 0.6;

  // One primary action: flashcards when any are waiting, otherwise the next step on the path.
  // When the path step itself is "flashcards", the flashcard task already covers it.
  const pathIsFlashcards = stage.page === 'flashcards';
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <section>
      <PageHeader title="Today" sub={`${date}. Here is your ${lang.name} plan.`} />
      {suggest && (
        <div className="banner">
          <TrendUp />
          <span className="banner-body">You know {learned} of the {levelVocab.length} words at this level. You are ready for <b>{nextLevel.label}</b>.</span>
          <MotionButton className="btn small primary" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, level: nextLevel.id, showRomaji: nextLevel.showRomanization, showFurigana: nextLevel.showReadingAid } }))}>Move up a level</MotionButton>
        </div>
      )}
      <div className="home-grid">
        <div className="card raised today">
          <div className="task">
            <span className={`task-icon ${cardsToDo ? 'on' : ''}`}>{cardsToDo ? <Cards /> : <CheckCircle />}</span>
            <span className="task-label">Flashcards</span>
            {cardsToDo ? (
              <>
                <h2>{queue.due.length ? `Review ${plural(queue.due.length, 'card')}` : `Learn ${plural(queue.newCards.length, 'new card')}`}</h2>
                <div>
                  <p className="muted">
                    {queue.due.length > 0 && queue.newCards.length > 0
                      ? `Plus ${plural(queue.newCards.length, 'new card')} for today. Reviews come first because you are about to forget them.`
                      : queue.due.length > 0 ? 'Reviews come first because you are about to forget them.' : 'Short daily sessions work better than long ones.'}
                  </p>
                  <div className="row"><MotionButton className="btn primary" onClick={() => nav('flashcards')}>Study flashcards<ArrowRight /></MotionButton></div>
                </div>
              </>
            ) : (
              <>
                <h2>All flashcards done for today</h2>
                <p className="muted">New cards unlock tomorrow. You can add words from Vocabulary at any time.</p>
              </>
            )}
          </div>
          <div className="task">
            <span className={`task-icon ${cardsToDo ? '' : 'on'}`}><Path /></span>
            <span className="task-label">Next on your learning path</span>
            <h2>{stage.title}</h2>
            <div>
              <ul>{stage.today.map((t) => <li key={t}>{t}</li>)}</ul>
              <div className="row">
                {!pathIsFlashcards && (
                  <MotionButton className={cardsToDo ? 'btn' : 'btn primary'} onClick={() => nav(stage.page)}>{stage.cta}</MotionButton>
                )}
                <MotionButton className="btn ghost" onClick={() => nav('path')}>See the whole path</MotionButton>
              </div>
            </div>
          </div>
        </div>
        <div className="home-side">
          <div className="card">
            <h2>Daily goal</h2>
            <div className="goal-rings">
              <Ring value={minutes} max={state.settings.dailyGoalMinutes} label="minutes" />
              <Ring value={today?.reviews ?? 0} max={state.settings.dailyGoalReviews} label="reviews" />
            </div>
          </div>
          <div className="card">
            <div className="streak">
              <Fire />
              <div>
                <p className="big">{plural(streak.current, 'day')}</p>
                <span className="muted small">Current streak. Longest: {plural(streak.longest, 'day')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="section-head">
        <h2>Activity</h2>
        <MotionButton className="btn small ghost" onClick={() => nav('activity')}>Open activity</MotionButton>
      </div>
      <div className="card">
        <Heatmap activity={progress.activity} onSelect={() => nav('activity')} />
        <div className="panel-foot"><StatsRow /></div>
      </div>
    </section>
  );
}
