import { activityCount, computeStreak, levelFor } from '../../lib/activity';
import { addDays, dayKey } from '../../lib/dates';
import { INK, PAPER, accentFor } from '../../lib/color';
import type { DayActivity, LangProgress } from '../../lib/types';
import type { CardView } from '../../languages/types';
import { isLearned } from '../../lib/srs';

/**
 * The year-in-review poster: one clean image of a year of study (stamp record, streak, totals and the characters
 * learned), drawn with Canvas 2D in the app's typography and accent. posterData() is pure (tested);
 * drawPoster() paints it.
 */

export const POSTER_W = 1600;
export const POSTER_H = 2000;

export interface PosterDay { key: string; level: 0 | 1 | 2 | 3 | 4; col: number; row: number; future: boolean }
export interface PosterData {
  year: number;
  days: PosterDay[];
  weeks: number;
  months: { label: string; col: number }[];
  stats: { daysStudied: number; longestStreak: number; answers: number; minutes: number; sentences: number };
  chars: string[];
}

const HAN = /\p{Script=Han}/u;
const HANGUL_SYLLABLE = /[가-힣]/;
/** Scripts a single learned character may be in: kana and kanji for Japanese, any hangul for Korean. */
const SINGLE: Record<string, RegExp> = { ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u, ko: /\p{Script=Hangul}/u };

/** The characters worth showing from a learned item: single characters as they are; words give their kanji (ja) or syllables (ko). */
export function charsFrom(item: string, lang: string): string[] {
  const chars = [...item.trim()];
  if (chars.length === 1) return (SINGLE[lang] ?? /\S/).test(chars[0]) ? chars : [];
  return chars.filter((c) => (lang === 'ko' ? HANGUL_SYLLABLE.test(c) : HAN.test(c)));
}

/** Years with any study, plus the current one, newest first. */
export function posterYears(activity: Record<string, DayActivity>, now = new Date()): number[] {
  const ys = new Set<number>([now.getFullYear()]);
  for (const [k, d] of Object.entries(activity)) if (activityCount(d) > 0) ys.add(Number(k.slice(0, 4)));
  return [...ys].filter(Number.isFinite).sort((a, b) => b - a);
}

/** Max characters drawn in the grid. */
export const POSTER_MAX_CHARS = 240;

export function posterData(
  year: number, p: LangProgress, lang: string, cardView: (id: string) => CardView | null, now = new Date(),
): PosterData {
  const first = new Date(year, 0, 1), last = new Date(year, 11, 31);
  const inYear = Object.fromEntries(Object.entries(p.activity).filter(([k]) => k.startsWith(`${year}-`)));
  const max = Math.max(0, ...Object.values(inYear).map(activityCount));
  const today = dayKey(now);
  const days: PosterDay[] = [];
  const months: { label: string; col: number }[] = [];
  const startOffset = first.getDay();
  for (let d = first, i = 0; d <= last; d = addDays(d, 1), i++) {
    const key = dayKey(d);
    const col = Math.floor((i + startOffset) / 7), row = d.getDay();
    if (d.getDate() === 1) months.push({ label: d.toLocaleString('en-US', { month: 'short' }), col });
    days.push({ key, col, row, level: levelFor(activityCount(inYear[key]), max), future: key > today });
  }
  const weeks = days[days.length - 1].col + 1;

  const values = Object.values(inYear);
  const stats = {
    daysStudied: values.filter((d) => activityCount(d) > 0).length,
    longestStreak: computeStreak(inYear, last).longest,
    answers: values.reduce((n, d) => n + d.reviews, 0),
    minutes: Math.floor(values.reduce((n, d) => n + d.seconds, 0) / 60),
    sentences: Object.keys(p.journal).filter((k) => k.startsWith(`${year}-`)).length,
  };

  // Characters: what was learned during the year (in order), then everything else known by now.
  const chars: string[] = [];
  const seen = new Set<string>();
  const add = (item: string) => { for (const c of charsFrom(item, lang)) if (!seen.has(c)) { seen.add(c); chars.push(c); } };
  for (const k of Object.keys(inYear).sort()) for (const item of inYear[k].learned ?? []) add(item);
  for (const [id, c] of Object.entries(p.cards)) {
    if (!isLearned(c) || !(c.last_review ?? '').startsWith(String(year))) continue;
    const v = cardView(id);
    if (v) add(v.word);
  }
  return { year, days, weeks, months, stats, chars: chars.slice(0, POSTER_MAX_CHARS) };
}

export interface PosterLook { theme: 'light' | 'dark'; accent: string; langName: string; nativeName: string; lang: string; made: Date }

const PALETTE = {
  light: { paper: PAPER.light, ink: INK.light, muted: '#5c6168', rule: '#dfe1e4' },
  dark: { paper: PAPER.dark, ink: INK.dark, muted: '#9ca1a8', rule: '#2a2d31' },
};
const STAMP: Record<1 | 2 | 3 | 4, { r: number; a: number }> = { 1: { r: 0.6, a: 0.45 }, 2: { r: 0.75, a: 0.65 }, 3: { r: 0.88, a: 0.85 }, 4: { r: 1, a: 1 } };
const SANS = '"Geist", "Noto Sans JP", "Noto Sans KR", "Yu Gothic UI", sans-serif';
const cjk = (lang: string) => (lang === 'ko' ? '"Noto Sans KR", "Malgun Gothic", sans-serif' : '"Noto Sans JP", "Yu Gothic UI", sans-serif');

/** Fonts must be loaded before drawing, or the canvas silently uses a fallback. */
export async function loadPosterFonts(data: PosterData, look: PosterLook): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const sample = data.chars.join('') + look.nativeName;
  await Promise.all([
    document.fonts.load(`600 200px ${SANS}`, '0123456789'),
    document.fonts.load(`400 40px ${SANS}`, 'A year of'),
    document.fonts.load(`500 40px ${SANS}`, 'days'),
    document.fonts.load(`400 60px ${cjk(look.lang)}`, sample || '日'),
  ]).catch(() => undefined);
}

const fmt = (n: number) => n.toLocaleString('en-US');

export function drawPoster(ctx: CanvasRenderingContext2D, data: PosterData, look: PosterLook): void {
  const c = PALETTE[look.theme];
  const accent = accentFor(look.accent, look.theme);
  const M = 120, W = POSTER_W - M * 2;
  ctx.save();
  ctx.fillStyle = c.paper;
  ctx.fillRect(0, 0, POSTER_W, POSTER_H);
  ctx.textBaseline = 'alphabetic';

  // Header: app name, the native name in the accent, the year large.
  ctx.fillStyle = c.muted;
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText(`Learn ${look.langName}`, M, M + 20);
  ctx.textAlign = 'right';
  ctx.fillStyle = accent.text;
  ctx.font = `400 44px ${cjk(look.lang)}`;
  ctx.fillText(look.nativeName, POSTER_W - M, M + 26);
  ctx.textAlign = 'left';
  ctx.fillStyle = c.ink;
  ctx.font = `600 230px ${SANS}`;
  ctx.fillText(String(data.year), M - 10, M + 270);
  ctx.fillStyle = c.muted;
  ctx.font = `400 46px ${SANS}`;
  ctx.fillText(`A year of ${look.langName}`, M, M + 350);

  // Totals: five figures on one line.
  const stats: [string, string][] = [
    [fmt(data.stats.daysStudied), data.stats.daysStudied === 1 ? 'day studied' : 'days studied'],
    [fmt(data.stats.longestStreak), 'longest streak'],
    [fmt(data.stats.answers), 'answers'],
    [fmt(Math.round(data.stats.minutes / 6) / 10), 'hours'],
    [fmt(data.stats.sentences), data.stats.sentences === 1 ? 'sentence' : 'sentences'],
  ];
  const statY = M + 500;
  ctx.strokeStyle = c.rule;
  ctx.lineWidth = 2;
  line(ctx, M, statY - 70, POSTER_W - M, statY - 70);
  stats.forEach(([v, label], i) => {
    const x = M + (W / stats.length) * i;
    ctx.fillStyle = c.ink;
    ctx.font = `500 76px ${SANS}`;
    ctx.fillText(v, x, statY + 20);
    ctx.fillStyle = c.muted;
    ctx.font = `400 28px ${SANS}`;
    ctx.fillText(label, x, statY + 66);
  });

  // The stamp record of the year.
  const hmTop = statY + 170;
  const pitch = W / data.weeks;
  const rMax = pitch * 0.4;
  ctx.font = `400 24px ${SANS}`;
  ctx.fillStyle = c.muted;
  for (const m of data.months) ctx.fillText(m.label, M + m.col * pitch, hmTop);
  for (const d of data.days) {
    const cx = M + d.col * pitch + pitch / 2, cy = hmTop + 30 + d.row * pitch + pitch / 2;
    if (d.future) continue;
    ctx.beginPath();
    if (d.level === 0) {
      ctx.arc(cx, cy, rMax * 0.82, 0, Math.PI * 2);
      ctx.strokeStyle = c.rule;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      const s = STAMP[d.level];
      ctx.arc(cx, cy, rMax * s.r, 0, Math.PI * 2);
      ctx.globalAlpha = s.a;
      ctx.fillStyle = accent.solid;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // The characters learned.
  const gridTop = hmTop + 30 + pitch * 7 + 110;
  const gridBottom = POSTER_H - M - 90;
  ctx.fillStyle = c.ink;
  ctx.font = `500 34px ${SANS}`;
  ctx.fillText(data.chars.length ? `Characters you learned` : 'Characters you learn will fill this space', M, gridTop - 30);
  if (data.chars.length) {
    ctx.fillStyle = c.muted;
    ctx.font = `400 28px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(fmt(data.chars.length), POSTER_W - M, gridTop - 30);
    ctx.textAlign = 'left';
  }
  line(ctx, M, gridTop - 10, POSTER_W - M, gridTop - 10);
  const H = gridBottom - gridTop - 10;
  const n = Math.max(1, data.chars.length);
  let cols = Math.max(1, Math.ceil(Math.sqrt((n * W) / H)));
  let size = W / cols;
  while (Math.ceil(n / cols) * size > H) { cols++; size = W / cols; }
  size = Math.min(size, 150);
  ctx.fillStyle = c.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(size * 0.62)}px ${cjk(look.lang)}`;
  data.chars.forEach((ch, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    ctx.fillText(ch, M + col * size + size / 2, gridTop + 10 + row * size + size / 2);
  });

  // Footer.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  line(ctx, M, POSTER_H - M - 40, POSTER_W - M, POSTER_H - M - 40);
  ctx.fillStyle = c.muted;
  ctx.font = `400 24px ${SANS}`;
  ctx.fillText(`Made on ${look.made.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, M, POSTER_H - M);
  ctx.textAlign = 'right';
  ctx.fillText(`${look.langName} study record`, POSTER_W - M, POSTER_H - M);
  ctx.restore();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
