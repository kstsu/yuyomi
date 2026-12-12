import { describe, it, expect } from 'vitest';
import { finishMessage, strokeMessage } from './strokeFeedback';

describe('strokeMessage', () => {
  it('says a perfect stroke is perfect', () => {
    expect(strokeMessage(0, { grade: 'perfect', issue: null })).toBe('Stroke 1 is perfect.');
  });

  it('says a stroke with small errors is good', () => {
    expect(strokeMessage(2, { grade: 'good', issue: null })).toBe('Stroke 3 is good.');
  });

  it.each([
    ['reversed', 'Stroke 2: wrong direction. Undo to try again.'],
    ['place', 'Stroke 2: in the wrong place. Undo to try again.'],
    ['short', 'Stroke 2: too short. Undo to try again.'],
    ['bend', 'Stroke 2: missing the bend. Undo to try again.'],
    ['start', 'Stroke 2: starts in the wrong place. Undo to try again.'],
  ] as const)('says why a stroke failed (%s)', (issue, text) => {
    expect(strokeMessage(1, { grade: 'wrong', issue })).toBe(text);
  });
});

describe('finishMessage', () => {
  it('says Perfect only when every stroke was perfect', () => {
    expect(finishMessage(['perfect', 'perfect'], 0, '')).toBe('Perfect! All strokes correct.');
  });

  it('says Good when all strokes were correct but one was only good', () => {
    expect(finishMessage(['perfect', 'good'], 0, '')).toBe('Good! All strokes correct.');
  });

  it('counts mistakes, even ones that were undone', () => {
    expect(finishMessage(['perfect', 'perfect'], 1, 'Stroke 2 is perfect.')).toBe('Finished with 1 stroke mistake.');
  });

  it('repeats why the last stroke failed', () => {
    expect(finishMessage(['wrong', 'wrong'], 2, 'Stroke 2: too short. Undo to try again.'))
      .toBe('Stroke 2: too short. Undo to try again. Finished with 2 stroke mistakes.');
  });
});
