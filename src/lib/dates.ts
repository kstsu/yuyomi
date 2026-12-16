/** Local-date helpers. Activity is keyed by local calendar day "YYYY-MM-DD". */
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  r.setDate(r.getDate() + n);
  return r;
}

export function formatLong(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a "YYYY-MM-DD" key of a day that exists (input from outside the window is checked with this). */
export function isDayKey(v: unknown): v is string {
  return typeof v === 'string' && DAY_KEY_RE.test(v) && dayKey(parseDayKey(v)) === v;
}
