import { isJapanese, toKana, toKatakana } from 'wanakana';
import { romanToHangul, SYLLABLE_BREAK } from '../../languages/ko/romanInput';
import type { LangId } from '../../lib/types';

/**
 * The built-in converter as pure state changes, so the input component only wires events to it.
 *
 * Japanese works like WanaKana's IME mode: the romaji just before the caret is turned into kana after every
 * keystroke, and what cannot be converted yet (a lone n, a doubled consonant) stays as romaji until it can.
 * Korean keeps the letters typed for the current word in a session and redraws its syllables from them on
 * every keystroke, so a final consonant can still move when a vowel follows (han → 한, hang → 항, hange → 한게)
 * and Backspace removes one letter instead of a whole syllable.
 */

/** The script the converter writes. Katakana is for answers that are written in katakana. */
export type TypingScript = 'hiragana' | 'katakana' | 'hangul';

/** The letters typed for the Korean word being written, and where its syllables are in the value. */
export interface RomanSession { start: number; raw: string; shown: string }

export interface FieldState { value: string; caret: number; session: RomanSession | null }

/** The script a language types into, given the expected answer (katakana words get katakana). */
export function scriptFor(lang: LangId, expected?: string): TypingScript {
  if (lang === 'ko') return 'hangul';
  return expected && KATAKANA_WORD.test(expected) ? 'katakana' : 'hiragana';
}
const KATAKANA_WORD = /^[\p{Script=Katakana}ー・\s]+$/u;

/** What changed between two values: text inserted at `at`, replacing `removed`. Null if it cannot be told. */
export function diffEdit(prev: string, next: string, caret: number): { at: number; inserted: string; removed: string } | null {
  const tail = next.slice(caret);
  if (!prev.endsWith(tail)) return null;
  const limit = Math.min(caret, prev.length - tail.length);
  let at = 0;
  while (at < limit && prev[at] === next[at]) at++;
  return { at, inserted: next.slice(at, caret), removed: prev.slice(at, prev.length - tail.length) };
}

const plain = (value: string, caret: number): FieldState => ({ value, caret, session: null });

/** Apply an edit made by the browser (typing, pasting, deleting) and convert what was typed. */
export function applyEdit(prev: FieldState, next: string, caret: number, script: TypingScript): FieldState {
  const edit = diffEdit(prev.value, next, caret);
  if (!edit || !edit.inserted) return plain(next, caret);
  return script === 'hangul' ? hangulEdit(prev, next, caret, edit) : kanaEdit(next, caret, script);
}

/** Romaji still waiting for more letters at the end of a converted run (a lone n, a doubled consonant). */
const PENDING_ROMAJI = /[A-Za-z'-]+$/;

/** Convert the romaji run that ends at the caret (WanaKana IME mode: unfinished romaji stays, and is remembered). */
function kanaEdit(next: string, caret: number, script: 'hiragana' | 'katakana'): FieldState {
  const head = next.slice(0, caret);
  let start = head.length;
  // The run stops at whitespace too, so Latin words typed or pasted earlier are never rewritten.
  while (start > 0 && !isJapanese(head[start - 1]) && !/\s/.test(head[start - 1])) start--;
  const run = head.slice(start);
  const kana = toKana(run, { IMEMode: script === 'katakana' ? 'toKatakana' : true });
  const converted = head.slice(0, start) + kana;
  const pending = PENDING_ROMAJI.exec(converted)?.[0];
  const session = pending ? { start: converted.length - pending.length, raw: pending, shown: pending } : null;
  return { value: converted + next.slice(caret), caret: converted.length, session };
}

const ROMAN_KEYS = /^[A-Za-z'’-]+$/;

function sessionHolds(s: RomanSession | null, value: string, at: number): s is RomanSession {
  return !!s && s.start + s.shown.length === at && value.slice(s.start, at) === s.shown;
}

function hangulEdit(prev: FieldState, next: string, caret: number, edit: { at: number; inserted: string; removed: string }): FieldState {
  if (!ROMAN_KEYS.test(edit.inserted)) return plain(next, caret);
  // Typing over a selection starts a new word where the selection was.
  const continuing = !edit.removed && sessionHolds(prev.session, prev.value, edit.at);
  // A lone apostrophe or hyphen outside a word is punctuation, not a syllable break.
  if (!continuing && [...edit.inserted].every((c) => SYLLABLE_BREAK.test(c))) return plain(next, caret);
  const start = continuing ? prev.session!.start : edit.at;
  const raw = (continuing ? prev.session!.raw : '') + edit.inserted.toLowerCase();
  const shown = romanToHangul(raw);
  return { value: next.slice(0, start) + shown + next.slice(caret), caret: start + shown.length, session: { start, raw, shown } };
}

/**
 * Backspace inside the Korean word being typed removes its last letter (한 → 하 + n gone → 하), not the whole
 * syllable. Returns null when the browser's own Backspace should run.
 */
export function applyBackspace(prev: FieldState, selStart: number, selEnd: number, script: TypingScript): FieldState | null {
  if (script !== 'hangul' || selStart !== selEnd || !sessionHolds(prev.session, prev.value, selStart)) return null;
  const { start } = prev.session;
  const raw = prev.session.raw.slice(0, -1);
  const shown = romanToHangul(raw);
  const value = prev.value.slice(0, start) + shown + prev.value.slice(selStart);
  return { value, caret: start + shown.length, session: raw ? { start, raw, shown } : null };
}

/**
 * Finish what is pending when the learner leaves the field or submits: the romaji being typed (a trailing n
 * becomes ん). Only that run changes; Latin text typed earlier or elsewhere (names, N5, links) is left alone, and
 * so is the value when nothing is pending. Korean has no pending state to close. Returns the same string when
 * nothing changes, so callers can skip an update.
 */
export function finishTyping(value: string, session: RomanSession | null, script: TypingScript): string {
  if (script === 'hangul' || !session) return value;
  const end = session.start + session.shown.length;
  if (!sessionHolds(session, value, end)) return value;
  const kana = script === 'katakana' ? toKatakana(session.shown) : toKana(session.shown);
  return value.slice(0, session.start) + kana + value.slice(end);
}
