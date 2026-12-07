import { useMemo } from 'react';
import { ArrowRight, TrendUp } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { StudyRecord } from '../activity/StudyRecord';
import { computeStreak } from '../../lib/activity';
import { dayKey } from '../../lib/dates';
import { currentStage } from '../path/currentStage';
import { StatsRow } from './StatsRow';
import { useStudyQueue } from '../flashcards/queue';
import { isLearned } from '../../lib/srs';
import { MotionButton } from '../../components/motion';
import { anchorFor } from './anchor';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Today: one large character from today's study as the anchor, one line with today's counts, one action, then
 * the study record. Everything else (level-up, the path, totals) sits quietly below the fold.
 */
export function Dashboard() {
  const { state, nav, update } = useApp();
  const { lang, progress } = useLang();
  const today = progress.activity[dayKey()];
  const streak = computeStreak(progress.activity);
  const stage = currentStage(lang.path, progress, state);
  const queue = useStudyQueue('all');
  const minutes = Math.floor((today?.seconds ?? 0) / 60);
  const reviews = today?.reviews ?? 0;
  const cardsToDo = queue.due.length + queue.newCards.length;
  const anchor = useMemo(() => anchorFor(lang, progress), [lang, progress]);

  // Level-up suggestion: most of the current level's vocabulary learned.
  const levelIdx = lang.levels.findIndex((l) => l.id === state.settings.level);
  const nextLevel = lang.levels[levelIdx + 1];
  const levelVocab = lang.vocabFor(state.settings.level);
  const learned = levelVocab.filter((v) => isLearned(progress.cards[lang.vocabCardId(v)])).length;
  const suggest = nextLevel && levelVocab.length > 0 && learned >= levelVocab.length * 0.6;

  // One primary action: flashcards when any are waiting, otherwise the next step on the path.
  const begin = cardsToDo ? 'flashcards' : stage.page;
  const beginHint = cardsToDo
    ? (queue.due.length ? `Starts with ${plural(queue.due.length, 'flashcard review')}` : `Starts with ${plural(queue.newCards.length, 'new flashcard')}`)
    : `Flashcards are done. Next on your path: ${stage.cta.toLowerCase()}`;
  const goalMet = reviews >= state.settings.dailyGoalReviews || minutes >= state.settings.dailyGoalMinutes;
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const size = [...anchor.text].length <= 2 ? '' : [...anchor.text].length <= 4 ? 'len-m' : 'len-l';

  const counts = [
    queue.due.length ? `${queue.due.length} to review` : 'No reviews due',
    `${queue.newCards.length} new`,
    `${minutes} of ${state.settings.dailyGoalMinutes} minutes`,
    `${reviews} of ${state.settings.dailyGoalReviews} answers`,
    streak.current ? `${plural(streak.current, 'day')} in a row` : 'Start a streak today',
  ];

  return (
    <section className="today">
      <h1 className="today-date">{date}</h1>
      <figure className="anchor">
        <span className={`anchor-glyph ${size}`} lang={lang.id}>{anchor.text}</span>
        <figcaption className="anchor-meta">
          <span className="anchor-caption">{anchor.caption}</span>
          {anchor.reading && anchor.reading !== anchor.text && <span lang={lang.id}>{anchor.reading}</span>}
          {anchor.meaning && <span>{anchor.meaning}</span>}
        </figcaption>
      </figure>
      <p className="today-line">
        {counts.map((c, i) => <span key={i}>{c}</span>)}
        {goalMet && <span className="ok">Daily goal met</span>}
      </p>
      <div className="today-action">
        <MotionButton className="btn primary large" onClick={() => nav(begin)} aria-describedby="begin-hint">Begin<ArrowRight /></MotionButton>
        <span id="begin-hint" className="muted small">{beginHint}</span>
      </div>

      <div className="today-record">
        <StudyRecord activity={progress.activity} onSelect={() => nav('activity')} />
      </div>

      <div className="today-more">
        {suggest && (
          <p className="quiet-line">
            <TrendUp />
            <span>You know {learned} of the {levelVocab.length} words at this level, so you are ready for <b>{nextLevel.label}</b>.</span>
            <MotionButton className="btn small" onClick={() => update((s) => ({ ...s, settings: { ...s.settings, level: nextLevel.id, showRomaji: nextLevel.showRomanization, showFurigana: nextLevel.showReadingAid } }))}>Move up a level</MotionButton>
          </p>
        )}
        <div className="ruled">
          <h2>Next on your path</h2>
          <p><b>{stage.title}</b></p>
          <ul className="quiet-list">{stage.today.map((t) => <li key={t}>{t}</li>)}</ul>
          <div className="row">
            {stage.page !== begin && <MotionButton className="btn" onClick={() => nav(stage.page)}>{stage.cta}</MotionButton>}
            <MotionButton className="btn ghost" onClick={() => nav('path')}>See the whole path</MotionButton>
          </div>
        </div>
        <div className="ruled">
          <h2>What you know</h2>
          <StatsRow />
        </div>
      </div>
    </section>
  );
}
