import { useState } from 'react';
import { CaretLeft, CaretRight, ImageSquare } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { LANGUAGES } from '../../languages';
import type { DayActivity } from '../../lib/types';
import { StudyRecord } from './StudyRecord';
import { PosterDialog } from './PosterDialog';
import { ForecastChart } from './ForecastChart';
import { Milestones } from './Milestones';
import { STAMP, dayLine } from './Heatmap';
import { activityCount, computeStreak, levelFor, mergeActivity, monthGrid } from '../../lib/activity';
import { dayKey, formatLong, parseDayKey } from '../../lib/dates';
import { StatsRow } from '../dashboard/StatsRow';
import { PageHeader } from '../../components/common';
import { MotionButton } from '../../components/motion';

type View = 'year' | 'month' | 'day';

export function ActivityPage() {
  const { state } = useApp();
  const { lang } = useLang();
  const [scope, setScope] = useState<'current' | 'all'>('current');
  const activity = scope === 'all'
    ? mergeActivity(Object.values(state.progress).map((p) => p?.activity ?? {}))
    : (state.progress[lang.id]?.activity ?? {});
  const [view, setView] = useState<View>('year');
  const [selected, setSelected] = useState(dayKey());
  const sel = parseDayKey(selected);
  const [ym, setYm] = useState({ y: sel.getFullYear(), m: sel.getMonth() });
  const streak = computeStreak(activity);
  const [poster, setPoster] = useState(false);

  const openDay = (k: string) => { setSelected(k); setView('day'); };

  return (
    <section>
      <PageHeader title="Study record" sub="Every review, lesson, journal sentence and practice session counts. Pick a day to see what you did."
        actions={LANGUAGES.filter((l) => l.available).length > 1 && (
          <div className="seg" role="group" aria-label="Languages shown">
            <MotionButton kind="tab" className={scope === 'current' ? 'active' : ''} onClick={() => setScope('current')}>{lang.name}</MotionButton>
            <MotionButton kind="tab" className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>All languages</MotionButton>
          </div>
        )} />
      <div className="tabs" role="tablist">
        {(['year', 'month', 'day'] as View[]).map((v) => (
          <MotionButton key={v} role="tab" aria-selected={view === v} className={view === v ? 'tab active' : 'tab'} onClick={() => setView(v)}>
            {v[0].toUpperCase() + v.slice(1)}
          </MotionButton>
        ))}
      </div>
      <div className="record-view">
        {view === 'year' && <StudyRecord activity={activity} onSelect={openDay} />}
        {view === 'month' && <MonthView activity={activity} y={ym.y} m={ym.m} onChange={(y, m) => setYm({ y, m })} onSelect={openDay} />}
        {view === 'day' && <DayView activity={activity} k={selected} onChange={setSelected} lang={lang.id} />}
      </div>
      <div className="grid2">
        <div className="card">
          <h2>Streak</h2>
          <p className="big">{streak.current} day{streak.current === 1 ? '' : 's'}</p>
          <span className="muted small">Longest: {streak.longest} day{streak.longest === 1 ? '' : 's'}</span>
        </div>
        <div className="card"><h2>What you know</h2><StatsRow /></div>
      </div>
      <div className="grid2">
        <Milestones />
        <ForecastChart />
      </div>
      <div className="card poster-cta">
        <div>
          <h2>Year in review</h2>
          <p className="muted">Turn your {lang.name} year into a poster: the stamps, your streak, totals and every character you learned.</p>
        </div>
        <MotionButton className="btn" onClick={() => setPoster(true)}><ImageSquare />Make my year poster</MotionButton>
      </div>
      {poster && <PosterDialog onClose={() => setPoster(false)} />}
    </section>
  );
}

function MonthView({ activity, y, m, onChange, onSelect }: { activity: Record<string, DayActivity>; y: number; m: number; onChange: (y: number, m: number) => void; onSelect: (k: string) => void }) {
  const { state } = useApp();
  const stamps = state.settings.heatmapStyle === 'stamps';
  const grid = monthGrid(y, m);
  const counts = grid.flat().filter(Boolean).map((d) => activityCount(activity[dayKey(d!)]));
  const max = Math.max(0, ...counts);
  const shift = (n: number) => { const d = new Date(y, m + n, 1); onChange(d.getFullYear(), d.getMonth()); };
  return (
    <div>
      <div className="period-nav">
        <MotionButton className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month" title="Previous month"><CaretLeft /></MotionButton>
        <h2>{new Date(y, m, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <MotionButton className="icon-btn" onClick={() => shift(1)} aria-label="Next month" title="Next month"><CaretRight /></MotionButton>
      </div>
      <table className="month">
        <thead><tr>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <th key={d}>{d}</th>)}</tr></thead>
        <tbody>
          {grid.map((w, i) => (
            <tr key={i}>{w.map((d, j) => {
              if (!d) return <td key={j} />;
              const k = dayKey(d); const a = activity[k]; const c = activityCount(a); const level = levelFor(c, max);
              return (
                <td key={j}>
                  <MotionButton className="mcell" onClick={() => onSelect(k)} aria-label={`${formatLong(d)}: ${dayLine(a)}`} title={dayLine(a)}>
                    <span>{d.getDate()}</span>{c > 0 && <small>{c}</small>}
                    {level > 0 && (stamps
                      ? <i className="mark stamp" aria-hidden="true" style={{ opacity: STAMP[level as 1].opacity, transform: `scale(${STAMP[level as 1].r / 5.5})` }} />
                      : <i className={`mark square hm-cell l${level}`} aria-hidden="true" />)}
                  </MotionButton>
                </td>
              );
            })}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayView({ activity, k, onChange, lang }: { activity: Record<string, DayActivity>; k: string; onChange: (k: string) => void; lang: string }) {
  const d = parseDayKey(k);
  const a = activity[k];
  const shift = (n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); onChange(dayKey(x)); };
  const rows: [string, number][] = [
    ['Flashcard and quiz answers', a?.reviews ?? 0],
    ['New cards learned', a?.newCards ?? 0],
    ['Lessons completed', a?.lessons ?? 0],
    ['Pronunciation attempts', a?.pron ?? 0],
    ['Journal sentences written', a?.writing ?? 0],
    ['Stories read', a?.reading ?? 0],
    ['Minutes studied', Math.floor((a?.seconds ?? 0) / 60)],
  ];
  return (
    <div>
      <div className="period-nav">
        <MotionButton className="icon-btn" onClick={() => shift(-1)} aria-label="Previous day" title="Previous day"><CaretLeft /></MotionButton>
        <h2>{formatLong(d)}</h2>
        <MotionButton className="icon-btn" onClick={() => shift(1)} aria-label="Next day" title="Next day"><CaretRight /></MotionButton>
      </div>
      <table className="breakdown"><tbody>
        {rows.map(([l, v]) => <tr key={l}><th scope="row">{l}</th><td>{v}</td></tr>)}
        <tr className="total"><th scope="row">Activity score</th><td>{activityCount(a)}</td></tr>
      </tbody></table>
      {a?.learned && a.learned.length > 0 && (
        <div className="day-learned">
          <h3>Learned this day</h3>
          <p lang={lang} className="learned-chars">{a.learned.join(' ')}</p>
        </div>
      )}
    </div>
  );
}
