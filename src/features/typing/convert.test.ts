import { describe, expect, it } from 'vitest';
import { applyBackspace, applyEdit, diffEdit, finishTyping, scriptFor, type FieldState, type TypingScript } from './convert';

const empty: FieldState = { value: '', caret: 0, session: null };

/** Type keys one by one at the caret, the way the browser would, and run the converter after each. */
function typeKeys(keys: string, script: TypingScript, from: FieldState = empty): FieldState {
  let f = from;
  for (const k of keys) {
    if (k === '\b') {
      const handled = applyBackspace(f, f.caret, f.caret, script);
      if (handled) { f = handled; continue; }
      const next = f.value.slice(0, f.caret - 1) + f.value.slice(f.caret);
      f = applyEdit(f, next, f.caret - 1, script);
      continue;
    }
    const next = f.value.slice(0, f.caret) + k + f.value.slice(f.caret);
    f = applyEdit(f, next, f.caret + 1, script);
  }
  return f;
}

describe('Japanese: romaji to kana while typing', () => {
  it.each([
    ['kana', 'かな'],
    ['taberu', 'たべる'],
    ['kitte', 'きって'],
    ['gakkou', 'がっこう'],
    ['konnnichiha', 'こんにちは'],
    ["kon'ya", 'こんや'],
    ['shinbunn', 'しんぶん'],
    ['ko-hi-', 'こーひー'],
    ['kyou', 'きょう'],
  ])('%s → %s', (keys, kana) => {
    expect(typeKeys(keys, 'hiragana').value).toBe(kana);
  });

  it('keeps a lone n until the next key decides', () => {
    expect(typeKeys('kan', 'hiragana').value).toBe('かn');
    expect(typeKeys('kana', 'hiragana').value).toBe('かな');
    expect(typeKeys('kanji', 'hiragana').value).toBe('かんじ');
  });

  it('writes katakana for uppercase letters and in katakana mode', () => {
    expect(typeKeys('TEREBI', 'hiragana').value).toBe('テレビ');
    expect(typeKeys('terebi', 'katakana').value).toBe('テレビ');
  });

  it('puts the caret after the converted text', () => {
    expect(typeKeys('ka', 'hiragana').caret).toBe(1);
  });

  it('converts text typed in the middle without touching what follows', () => {
    const start: FieldState = { value: 'あい', caret: 1, session: null };
    const f = typeKeys('ka', 'hiragana', start);
    expect(f).toMatchObject({ value: 'あかい', caret: 2 });
  });

  it('does not convert when deleting', () => {
    const f = typeKeys('ka', 'hiragana');
    const del = applyEdit(f, '', 0, 'hiragana');
    expect(del.value).toBe('');
    expect(typeKeys('kan\b', 'hiragana').value).toBe('か');
  });

  it('leaves kanji and kana from a system keyboard alone', () => {
    const f = applyEdit(empty, '食べる', 3, 'hiragana');
    expect(f.value).toBe('食べる');
  });

  it('finishes a trailing n when leaving the field', () => {
    expect(finishTyping('かn', typeKeys('kan', 'hiragana').session, 'hiragana')).toBe('かん');
    const typed = typeKeys('terebin', 'katakana');
    expect(typed.value).toBe('テレビn');
    expect(finishTyping(typed.value, typed.session, 'katakana')).toBe('テレビン');
  });

  it('turns kon into こん on leaving, and konn is already こん', () => {
    const f = typeKeys('kon', 'hiragana');
    expect(f.value).toBe('こn');
    expect(finishTyping(f.value, f.session, 'hiragana')).toBe('こん');
    const g = typeKeys('konn', 'hiragana');
    expect(finishTyping(g.value, g.session, 'hiragana')).toBe('こん');
  });

  it('returns the value unchanged when nothing is pending', () => {
    for (const text of ['I met John at N5 today', '今日はNHKを見た', 'https://a.b/c', 'たべる']) {
      expect(finishTyping(text, null, 'hiragana')).toBe(text);
    }
    const done = typeKeys('taberu', 'hiragana');
    expect(finishTyping(done.value, done.session, 'hiragana')).toBe('たべる');
  });

  it('finishes only the run at the caret when Latin text is elsewhere', () => {
    const f = typeKeys('kan', 'hiragana', { value: 'NHK  JR', caret: 4, session: null });
    expect(f.value).toBe('NHK かn JR');
    expect(finishTyping(f.value, f.session, 'hiragana')).toBe('NHK かん JR');
  });

  it('ignores a pending run that no longer matches the value', () => {
    expect(finishTyping('abc', { start: 0, raw: 'n', shown: 'n' }, 'hiragana')).toBe('abc');
  });

  it('does nothing for Korean', () => {
    expect(finishTyping('han', { start: 0, raw: 'han', shown: '한' }, 'hangul')).toBe('han');
  });
});

describe('Korean: romanization to Hangul while typing', () => {
  it.each([
    ['hangeul', '한글'],
    ['annyeonghaseyo', '안녕하세요'],
    ["meog'eoyo", '먹어요'],
    ['gamsahabnida', '감사합니다'],
  ])('%s → %s', (keys, hangul) => {
    expect(typeKeys(keys, 'hangul').value).toBe(hangul);
  });

  it('moves a final consonant when the next vowel arrives', () => {
    expect(typeKeys('han', 'hangul').value).toBe('한');
    expect(typeKeys('hang', 'hangul').value).toBe('항');
    expect(typeKeys('hange', 'hangul').value).toBe('한게');
  });

  it('removes one letter with Backspace, not a whole syllable', () => {
    expect(typeKeys('han\b', 'hangul').value).toBe('하');
    expect(typeKeys('hangeul\b', 'hangul').value).toBe('한그');
    expect(typeKeys('ha\b\b', 'hangul')).toMatchObject({ value: '', session: null });
  });

  it('starts a new word after a space', () => {
    const f = typeKeys('an meog', 'hangul');
    expect(f.value).toBe('안 먹');
    expect(f.session).toMatchObject({ start: 2, raw: 'meog' });
  });

  it('lets the browser delete a syllable after the word is finished', () => {
    const f = typeKeys('han ', 'hangul');
    expect(applyBackspace(f, f.caret, f.caret, 'hangul')).toBeNull();
  });

  it('starts over when the caret moved away from the word', () => {
    const f = typeKeys('han', 'hangul');
    const moved: FieldState = { ...f, caret: 0 };
    const g = typeKeys('ga', 'hangul', moved);
    expect(g.value).toBe('가한');
  });

  it('keeps a hyphen or apostrophe typed on its own', () => {
    expect(typeKeys('-', 'hangul').value).toBe('-');
  });

  it('passes Hangul from a Korean keyboard through unchanged', () => {
    const f = applyEdit(empty, '먹어요', 3, 'hangul');
    expect(f).toEqual({ value: '먹어요', caret: 3, session: null });
  });

  it('treats a paste of letters as typing', () => {
    expect(applyEdit(empty, 'hangeul', 7, 'hangul').value).toBe('한글');
  });

  it('starts a new word when typing over a selection', () => {
    const f: FieldState = { value: '한글', caret: 2, session: null };
    expect(applyEdit(f, 'a', 1, 'hangul')).toMatchObject({ value: '아', caret: 1 });
  });
});

describe('helpers', () => {
  it('tells an insertion from the previous and next value', () => {
    expect(diffEdit('ab', 'axb', 2)).toEqual({ at: 1, inserted: 'x', removed: '' });
    expect(diffEdit('abc', 'ac', 1)).toEqual({ at: 1, inserted: '', removed: 'b' });
    expect(diffEdit('abc', 'zzz', 1)).toBeNull();
  });

  it('picks katakana only for katakana answers', () => {
    expect(scriptFor('ja', 'テレビ')).toBe('katakana');
    expect(scriptFor('ja', 'たべる')).toBe('hiragana');
    expect(scriptFor('ja')).toBe('hiragana');
    expect(scriptFor('ko', 'テレビ')).toBe('hangul');
  });
});
