import type { StrokeCheck, StrokeGrade, StrokeIssue } from './strokes';

/** Why a stroke failed, in plain words for a beginner. */
export const ISSUE_TEXT: Record<StrokeIssue, string> = {
  reversed: 'Wrong direction',
  place: 'In the wrong place',
  short: 'Too short',
  long: 'Too long',
  bend: 'Missing the bend',
  shape: 'Wrong shape',
  start: 'Starts in the wrong place',
  end: 'Ends in the wrong place',
};

/** The message after one stroke (index from 0). */
export function strokeMessage(index: number, check: Pick<StrokeCheck, 'grade' | 'issue'>): string {
  const n = index + 1;
  if (check.grade === 'perfect') return `Stroke ${n} is perfect.`;
  if (check.grade === 'good') return `Stroke ${n} is good.`;
  return `Stroke ${n}: ${(check.issue ? ISSUE_TEXT[check.issue] : 'Not quite').toLowerCase()}. Undo to try again.`;
}

/**
 * The message once every stroke is drawn. "Perfect" only when every stroke was perfect and no mistake was made
 * on the way (an undone wrong stroke still counts), "Good" when all were correct, else the number of mistakes,
 * after the last stroke's own message when that one was wrong.
 */
export function finishMessage(grades: readonly StrokeGrade[], mistakes: number, last: string): string {
  if (mistakes === 0) return grades.every((g) => g === 'perfect') ? 'Perfect! All strokes correct.' : 'Good! All strokes correct.';
  const lastWrong = grades[grades.length - 1] === 'wrong';
  return `${lastWrong ? last + ' ' : ''}Finished with ${mistakes} stroke mistake${mistakes > 1 ? 's' : ''}.`;
}
