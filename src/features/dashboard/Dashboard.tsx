import { useMemo } from 'react';
import { TrendUp } from '../../components/icons';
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
import { StudyNowPanel } from '../session/StudyNowPanel';
import { panelCopy } from '../session/panelCopy';
import { sessionKey, useRememberedSession } from '../session/sessionMemory';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Today: the Study now button first (the one action), then one large character from today's study as the anchor,
 * one line with today's counts, and the study record. Everything else (level-up, the path, totals) sits quietly
 * below the fold.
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
  const anchor = useMemo(() => anchorFor(lang, progress), [lang, progress]);

  // Level-up suggestion: most of the current level's vocabulary learned.
  const levelIdx = lang.levels.findIndex((l) => l.id === state.settings.level);
  const nextLevel = lang.levels[levelIdx + 1];
  const levelVocab = lang.vocabFor(state.settings.level);
  const learned = levelVocab.filter((v) => isLearned(progress.cards[lang.vocabCardId(v)])).length;
  const suggest = nextLevel && levelVocab.length > 0 && learned >= levelVocab.length * 0.6;

  // One primary action: today's session (cards, a listening question, a sentence to say), see features/session.
  const remembered = useRememberedSession(sessionKey(lang.id, dayKey()));
  const studyNow = panelCopy(queue.due.length, queue.newCards.length, remembered);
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
      <StudyNowPanel copy={studyNow} onOpen={(to) => nav(to === 'session' ? 'study-now' : 'shadowing')} />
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
            <MotionButton className="btn" onClick={() => nav(stage.page)}>{stage.cta}</MotionButton>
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
