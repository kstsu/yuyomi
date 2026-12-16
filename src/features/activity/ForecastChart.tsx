import { useMemo } from 'react';
import { useApp, useLang } from '../../lib/store';
import { enabledDeckIds, studiedCards } from '../../lib/customDecks';
import { dayLabel, forecastLine, reviewForecast, todayLine } from '../../lib/forecast';

const W = 420, BASE = 92, TOP = 20, BAR = 26;
const PITCH = W / 7;

/**
 * Record > Reviews coming up: tomorrow in words, then the next seven days as thin ink bars.
 * One series, one hue (the accent), a quiet baseline, and only the busiest day and tomorrow carry a number;
 * every day is in the hidden table for screen readers and in each bar's tooltip.
 */
export function ForecastChart() {
  const { state } = useApp();
  const { lang, progress } = useLang();
  const level = state.settings.level;
  const forecast = useMemo(() => reviewForecast(progress.cards, new Date(), undefined, studiedCards(lang.decks, level, enabledDeckIds(progress.decks))), [progress.cards, progress.decks, lang, level]);
  const empty = Object.keys(progress.cards).length === 0;
  const peak = forecast.days.findIndex((d) => d.count === forecast.max && d.count > 0);

  return (
    <div className="card forecast">
      <h2>Reviews coming up</h2>
      {empty ? (
        <p className="muted">Add words to your flashcards and the reviews coming up will show here.</p>
      ) : (
        <>
          <p className="forecast-line">{forecastLine(forecast)} <span className="muted">{todayLine(forecast)}</span></p>
          <svg viewBox={`0 0 ${W} ${BASE + 24}`} className="forecast-svg" aria-hidden="true" focusable="false">
            <line x1={0} x2={W} y1={BASE + 0.5} y2={BASE + 0.5} className="forecast-axis" />
            {forecast.days.map((d, i) => {
              const cx = PITCH * i + PITCH / 2;
              const h = d.count === 0 ? 0 : Math.max(2, Math.round((d.count / forecast.max) * (BASE - TOP)));
              const label = dayLabel(d, i);
              const showValue = d.count > 0 && (i === 1 || i === peak);
              return (
                <g key={d.key}>
                  {h > 0 && <rect x={cx - BAR / 2} y={BASE - h} width={BAR} height={h} rx={2} className="forecast-bar"><title>{`${label}: ${d.count} ${d.count === 1 ? 'review' : 'reviews'}`}</title></rect>}
                  {showValue && <text x={cx} y={BASE - h - 6} textAnchor="middle" className="forecast-value">{d.count}</text>}
                  <text x={cx} y={BASE + 16} textAnchor="middle" className={i === 0 ? 'hm-label forecast-today' : 'hm-label'}>{label}</text>
                </g>
              );
            })}
          </svg>
          <table className="sr-only">
            <caption>Reviews due in the next 7 days</caption>
            <thead><tr><th scope="col">Day</th><th scope="col">Reviews</th></tr></thead>
            <tbody>{forecast.days.map((d, i) => <tr key={d.key}><th scope="row">{dayLabel(d, i)}</th><td>{d.count}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </div>
  );
}
