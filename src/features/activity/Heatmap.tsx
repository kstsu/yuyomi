import { useMemo, useState } from 'react';
import { buildHeatmap, type HeatCell } from '../../lib/activity';
import type { DayActivity } from '../../lib/types';

const CELL = 11, GAP = 3, LEFT = 30, TOP = 18;

export function Heatmap({ activity, end, onSelect }: { activity: Record<string, DayActivity>; end?: Date; onSelect?: (key: string) => void }) {
  const hm = useMemo(() => buildHeatmap(activity, end ?? new Date()), [activity, end]);
  const [tip, setTip] = useState<{ x: number; y: number; cell: HeatCell } | null>(null);
  const width = LEFT + hm.weeks.length * (CELL + GAP);
  const height = TOP + 7 * (CELL + GAP);

  const tipText = (c: HeatCell) => {
    const a = activity[c.key];
    const reviews = a ? a.reviews : 0;
    const minutes = a ? Math.floor(a.seconds / 60) : 0;
    const date = c.date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    return `${reviews} review${reviews === 1 ? '' : 's'}, ${minutes} minute${minutes === 1 ? '' : 's'} on ${date}`;
  };

  return (
    <div className="heatmap">
      <div className="heatmap-scroll">
        <svg width={width} height={height} role="grid" aria-label={`Activity in the last year: ${hm.total} total`}>
          {hm.months.map((m) => (
            <text key={m.col + m.label} x={LEFT + m.col * (CELL + GAP)} y={10} className="hm-label">{m.label}</text>
          ))}
          {['Mon', 'Wed', 'Fri'].map((d, i) => (
            <text key={d} x={0} y={TOP + (1 + i * 2) * (CELL + GAP) + 9} className="hm-label">{d}</text>
          ))}
          {hm.weeks.map((w, col) => w.map((c, row) => c.inRange && (
            <rect key={c.key} x={LEFT + col * (CELL + GAP)} y={TOP + row * (CELL + GAP)} width={CELL} height={CELL} rx={2}
              className={`hm-cell l${c.level}`} tabIndex={-1}
              onMouseEnter={(e) => setTip({ x: e.clientX, y: e.clientY, cell: c })}
              onMouseLeave={() => setTip(null)}
              onClick={() => onSelect?.(c.key)}>
              <title>{tipText(c)}</title>
            </rect>
          )))}
        </svg>
      </div>
      <div className="hm-legend">
        <span className="muted">{hm.total} study {hm.total === 1 ? 'action' : 'actions'} in the last year</span>
        <span className="legend">Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`hm-cell l${l}`} />)} More</span>
      </div>
      {tip && <div className="tooltip" style={{ left: tip.x + 12, top: tip.y - 36 }}>{tipText(tip.cell)}</div>}
    </div>
  );
}
