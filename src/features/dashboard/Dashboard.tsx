import { useApp, useLang } from '../../lib/store';
import { Ring } from '../../components/common';
import { Heatmap } from '../activity/Heatmap';
import { computeStreak } from '../../lib/activity';
import { dayKey } from '../../lib/dates';
import { currentStage } from '../path/currentStage';
import { StatsRow } from './StatsRow';
import { useStudyQueue } from '../flashcards/queue';
import { isLearned } from '../../lib/srs';

export function Dashboard() {
  const { state, nav, update } = useApp();
  const { lang, progress } = useLang();
  const today = progress.activity[dayKey()];
  const streak = computeStreak(progress.activity);
  const stage = currentStage(lang.path, progress, state);
  const queue = useStudyQueue('all');
  const minutes = Math.floor((today?.seconds ?? 0) / 60);

  // Level-up suggestion: most of the current level's vocabulary learned and the path stages done.
  const levelIdx = lang.levels.findIndex((l) => l.id === state.settings.level);
  const nextLevel = lang.levels[levelIdx + 1];
  const levelVocab = lang.vocabFor(state.settings.level);
  const learned = levelVocab.filter((v) => isLearned(progress.cards[lang.vocabCardId(v)])).length;
  const suggest = nextLevel && levelVocab.length > 0 && learned >= levelVocab.length * 0.6;

  return (
    <section>
      <h1>{lang.nativeName} <span className="muted small">Welcome back</span></h1>
      {suggest && (
        <div className="banner">
          You've learned {learned} of {levelVocab.length} words at this level — you could move up to <b>{nextLevel.label}</b>.
          <button className="btn small primary" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, level: nextLevel.id, showRomaji: nextLevel.showRomanization, showFurigana: nextLevel.showReadingAid } }))}>Level up</button>
        </div>
      )}
      <div className="grid3">
        <div className="card goal">
          <h2>Today's goal</h2>
          <div className="row">
            <Ring value={minutes} max={state.settings.dailyGoalMinutes} label="minutes" />
            <Ring value={today?.reviews ?? 0} max={state.settings.dailyGoalReviews} label="reviews" />
          </div>
        </div>
        <div className="card">
          <h2>Flashcards</h2>
          <p className="big">{queue.due.length} <small className="muted">due</small></p>
          <p className="muted">{queue.newCards.length} new available today</p>
          <button className="btn primary" onClick={() => nav('flashcards')} disabled={!queue.due.length && !queue.newCards.length}>
            {queue.due.length + queue.newCards.length ? 'Study now' : 'All done for today'}
          </button>
        </div>
        <div className="card">
          <h2>Streak</h2>
          <p className="big">{streak.current} <small className="muted">day{streak.current === 1 ? '' : 's'}</small></p>
          <p className="muted">Longest: {streak.longest}</p>
        </div>
      </div>
      <div className="card next-step">
        <h2>Next step on your path</h2>
        <h3>{stage.title}</h3>
        <ul>{stage.today.map((t) => <li key={t}>{t}</li>)}</ul>
        <div className="row">
          <button className="btn primary" onClick={() => nav(stage.page)}>{stage.cta}</button>
          <button className="btn" onClick={() => nav('path')}>See full learning path</button>
        </div>
      </div>
      <div className="card">
        <h2>Activity</h2>
        <Heatmap activity={progress.activity} onSelect={() => nav('activity')} />
      </div>
      <div className="card"><StatsRow /></div>
    </section>
  );
}
