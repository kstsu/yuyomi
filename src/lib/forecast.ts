import { addDays, dayKey } from './dates';
import type { StoredCard } from './types';

export interface ForecastDay {
  /** Local calendar day "YYYY-MM-DD", the same keys the study record uses. */
  key: string;
  date: Date;
  count: number;
}

export interface Forecast {
  days: ForecastDay[];
  /** Reviews due tomorrow (the second day). */
  tomorrow: number;
  /** The busiest day's count, at least 1 so a chart can scale by it. */
  max: number;
  /** Every card due in the window. */
  total: number;
}

export const FORECAST_DAYS = 7;

/**
 * How many cards fall due on each of the next `span` local days, starting with today.
 * Days run from local midnight to local midnight (the same boundary as the study record). Cards that are
 * already overdue count toward today, since that is when they will be asked. Cards due after the window are left out.
 * `include` picks the cards that count (see `studiedCards`); without it every card does.
 */
export function reviewForecast(cards: Record<string, StoredCard>, now: Date = new Date(), span: number = FORECAST_DAYS, include?: (id: string) => boolean): Forecast {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days: ForecastDay[] = Array.from({ length: span }, (_, i) => {
    const date = addDays(today, i);
    return { key: dayKey(date), date, count: 0 };
  });
  const index = new Map(days.map((d, i) => [d.key, i]));
  const startOfTomorrow = addDays(today, 1).getTime();
  for (const [id, card] of Object.entries(cards)) {
    if (include && !include(id)) continue;
    const due = new Date(card.due);
    const t = due.getTime();
    if (!Number.isFinite(t)) continue;
    const i = t < startOfTomorrow ? 0 : index.get(dayKey(due));
    if (i !== undefined) days[i].count++;
  }
  const total = days.reduce((n, d) => n + d.count, 0);
  return { days, tomorrow: days[1]?.count ?? 0, max: Math.max(1, ...days.map((d) => d.count)), total };
}

const reviews = (n: number) => `${n} review${n === 1 ? '' : 's'}`;

/** The headline sentence for the forecast. */
export function forecastLine(f: Forecast): string {
  return f.tomorrow === 0 ? 'Nothing is due tomorrow.' : `You'll have ${reviews(f.tomorrow)} tomorrow.`;
}

/** A short second line about today. */
export function todayLine(f: Forecast): string {
  const n = f.days[0]?.count ?? 0;
  return n === 0 ? 'Nothing is due today.' : `${reviews(n)} due today.`;
}

/** "Today", then short weekday names. */
export function dayLabel(d: ForecastDay, i: number): string {
  return i === 0 ? 'Today' : d.date.toLocaleDateString('en-US', { weekday: 'short' });
}
