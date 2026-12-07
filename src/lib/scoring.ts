
export function levenshtein<T>(a: T[], b: T[]): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export type DiffStatus = 'ok' | 'wrong' | 'missing' | 'extra';
export interface DiffItem {
  text: string; // target mora (or heard mora for 'extra')
  status: DiffStatus;
  heard?: string;
}

/** Align target vs heard morae and label each target mora. */
export function diffUnits(target: string[], heard: string[]): DiffItem[] {
  const n = target.length, m = heard.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (target[i - 1] === heard[j - 1] ? 0 : 1));
  const out: DiffItem[] = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (target[i - 1] === heard[j - 1] ? 0 : 1)) {
      const ok = target[i - 1] === heard[j - 1];
      out.push({ text: target[i - 1], status: ok ? 'ok' : 'wrong', heard: ok ? undefined : heard[j - 1] });
      i--; j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      out.push({ text: target[i - 1], status: 'missing' });
      i--;
    } else {
      out.push({ text: heard[j - 1], status: 'extra' });
      j--;
    }
  }
  return out.reverse();
}

export interface PronunciationResult {
  score: number; // 0-100
  target: string; // normalized target (phonetic form)
  heard: string; // normalized transcript
  diff: DiffItem[];
}

export interface Phonetics {
  normalize: (text: string) => string;
  toUnits: (normalized: string) => string[];
}

/**
 * Score a transcript against the target reading, language-agnostic.
 * `targetReading` is the phonetic form (kana reading for ja, pronunciation form for ko).
 * `alternatives` are surface spellings the recognizer may output (e.g. kanji); they are mapped to the reading.
 */
export function scorePronunciation(ph: Phonetics, targetReading: string, transcript: string, alternatives: string[] = []): PronunciationResult {
  const target = ph.normalize(targetReading);
  // Strip punctuation on both sides so quotes, 、 or ： in the transcript don't hide a surface form.
  const strip = (x: string) => x.normalize('NFKC').replace(/[\p{P}\p{S}\s]/gu, '');
  let heardRaw = strip(transcript);
  for (const alt of alternatives) {
    const a = strip(alt);
    if (a && heardRaw.includes(a)) heardRaw = heardRaw.replaceAll(a, targetReading);
  }
  const heard = ph.normalize(heardRaw);
  const t = ph.toUnits(target), h = ph.toUnits(heard);
  const dist = levenshtein(t, h);
  const score = t.length === 0 ? 0 : Math.max(0, Math.round(100 * (1 - dist / Math.max(t.length, h.length))));
  return { score, target, heard, diff: diffUnits(t, h) };
}
