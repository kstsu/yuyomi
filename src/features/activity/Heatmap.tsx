import { useMemo, useState } from 'react';
import { buildHeatmap, type HeatCell } from '../../lib/activity';
import { dayKey } from '../../lib/dates';
import type { DayActivity, HeatmapStyle } from '../../lib/types';

const CELL = 11, GAP = 3, LEFT = 30, TOP = 18;
const PITCH = CELL + GAP;
/** Stamp radius and ink strength per level: busier days leave a bigger, darker seal. */
export const STAMP: Record<1 | 2 | 3 | 4, { r: number; opacity: number }> = {
  1: { r: 3.4, opacity: 0.45 },
  2: { r: 4.2, opacity: 0.65 },
  3: { r: 4.9, opacity: 0.85 },
  4: { r: 5.5, opacity: 1 },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line describing a day, used by the tooltip and by each mark's <title>. */
export function dayLine(a: DayActivity | undefined): string {
  if (!a) return 'No study';
  const parts = [plural(a.reviews, 'answer'), plural(Math.floor(a.seconds / 60), 'minute')];
  if (a.lessons) parts.push(plural(a.lessons, 'lesson'));
  if (a.writing) parts.push('journal sentence');
  if (a.reading) parts.push(plural(a.reading, 'story', 'stories'));
  return parts.join(', ');
}

/**
 * A year of study. Squares: a grid with one square a day, darker on busier days. Stamps: each studied day is a small
 * round seal whose size and ink show how much was done. Both are tinted with the accent. Hovering a day shows what was learned.
 */
export function Heatmap({ activity, end, onSelect, variant = 'squares', lang }: {
  activity: Record<string, DayActivity>; end?: Date; onSelect?: (key: string) => void; variant?: HeatmapStyle; lang?: string;
}) {
  const hm = useMemo(() => buildHeatmap(activity, end ?? new Date()), [activity, end]);
  const [tip, setTip] = useState<{ x: number; y: number; cell: HeatCell } | null>(null);
  const width = LEFT + hm.weeks.length * PITCH;
  const height = TOP + 7 * PITCH;
  const today = dayKey();

  const date = (c: HeatCell) => c.date.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
  const hover = (c: HeatCell) => ({
    onMouseEnter: (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, cell: c }),
    onMouseMove: (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, cell: c }),
    onMouseLeave: () => setTip(null),
    onClick: () => onSelect?.(c.key),
  });

  const studied = hm.weeks.reduce((n, w) => n + w.filter((c) => c.inRange && c.count > 0).length, 0);
  const tipLearned = tip ? activity[tip.cell.key]?.learned : undefined;

  return (
    <div className={`heatmap heatmap-${variant}`}>
      <div className="heatmap-scroll">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="heatmap-svg" role="img"
          aria-label={`Study record for the last year: ${studied} days studied, ${hm.total} study actions`}>
          {/* A month that starts in the last column has no room for its name. */}
          {hm.months.filter((m) => m.col < hm.weeks.length - 1).map((m) => (
            <text key={m.col + m.label} x={LEFT + m.col * PITCH} y={10} className="hm-label">{m.label}</text>
          ))}
          {['Mon', 'Wed', 'Fri'].map((d, i) => (
            <text key={d} x={0} y={TOP + (1 + i * 2) * PITCH + 9} className="hm-label">{d}</text>
          ))}
          {hm.weeks.map((w, col) => w.map((c, row) => {
            if (!c.inRange) return null;
            const x = LEFT + col * PITCH, y = TOP + row * PITCH;
            const title = <title>{`${date(c)}: ${dayLine(activity[c.key])}`}</title>;
            if (variant === 'squares') {
              return <rect key={c.key} x={x} y={y} width={CELL} height={CELL} rx={2} className={`hm-cell l${c.level}${c.key === today ? ' today' : ''}`} {...hover(c)}>{title}</rect>;
            }
            const cx = x + CELL / 2, cy = y + CELL / 2;
            return (
              <g key={c.key} className="stamp-cell" {...hover(c)}>
                <rect x={x - 1} y={y - 1} width={PITCH} height={PITCH} className="stamp-hit" />
                {c.level === 0
                  ? <circle cx={cx} cy={cy} r={4.6} className="stamp-empty" />
                  : <circle cx={cx} cy={cy} r={STAMP[c.level].r} className="stamp" style={{ opacity: STAMP[c.level].opacity }} />}
                {c.key === today && <circle cx={cx} cy={cy} r={6.2} className="stamp-today" />}
                {title}
              </g>
            );
          }))}
        </svg>
      </div>
      <div className="hm-legend">
        <span className="muted">{plural(studied, 'day')} studied in the last year</span>
        {variant === 'squares' ? (
          <span className="legend">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`hm-cell l${l}`} />)} More</span>
        ) : (
          <span className="legend" aria-hidden="true">Less
            <svg width={70} height={12} className="stamp-legend">
              <circle cx={6} cy={6} r={4.6} className="stamp-empty" />
              {([1, 2, 3, 4] as const).map((l) => <circle key={l} cx={6 + l * 15} cy={6} r={STAMP[l].r} className="stamp" style={{ opacity: STAMP[l].opacity }} />)}
            </svg>
          More</span>
        )}
      </div>
      {tip && (
        <div className="tooltip" style={{ left: Math.min(tip.x + 14, window.innerWidth - 330), top: tip.y + 16 }} aria-hidden="true">
          <b>{date(tip.cell)}</b><br />
          {dayLine(activity[tip.cell.key])}
          {tipLearned && tipLearned.length > 0 && (
            <span className="tip-learned" lang={lang}>{tipLearned.slice(-12).join(' ')}</span>
          )}
        </div>
      )}
    </div>
  );
}
