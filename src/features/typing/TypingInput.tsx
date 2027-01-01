import { useId, useLayoutEffect, useRef, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type KeyboardEvent, type RefObject, type TextareaHTMLAttributes } from 'react';
import { useApp } from '../../lib/store';
import type { LangId } from '../../lib/types';
import { applyBackspace, applyEdit, finishTyping, scriptFor, type RomanSession, type TypingScript } from './convert';
import { TypingModeSwitch } from './TypingModeSwitch';
import './typing.css';

interface ConverterOptions<T> {
  value: string;
  onValueChange: (value: string) => void;
  script: TypingScript;
  enabled: boolean;
  /** The element's ref, when the caller needs it too (the journal inserts words at the caret). */
  fieldRef?: RefObject<T | null>;
}

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * Wires the converter (./convert.ts) to a controlled input or textarea. The value stays in React state and
 * the caret is put back after each conversion, so it never jumps. While a system IME is composing
 * (Windows Japanese or Korean keyboard), its events are passed through untouched.
 */
export function useTypingConverter<T extends Field>({ value, onValueChange, script, enabled, fieldRef }: ConverterOptions<T>) {
  const ownRef = useRef<T>(null);
  const ref = fieldRef ?? ownRef;
  const session = useRef<RomanSession | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const composing = useRef(false);

  // After React writes a converted value, the browser puts the caret at the end: move it to where typing was.
  useLayoutEffect(() => {
    const el = ref.current, caret = pendingCaret.current;
    pendingCaret.current = null;
    if (el && caret !== null && document.activeElement === el) el.setSelectionRange(caret, caret);
  }, [value, ref]);

  const commit = (next: { value: string; caret: number; session: RomanSession | null }) => {
    session.current = next.session;
    pendingCaret.current = next.caret;
    onValueChange(next.value);
  };

  /**
   * Finish pending romaji (a trailing n becomes ん) when leaving the field or pressing Enter. Answer checking
   * normalizes leftover romaji too (lib/answers.ts), so this only keeps the field showing what is checked.
   */
  const finish = () => {
    const pending = session.current;
    session.current = null;
    if (!enabled) return;
    const done = finishTyping(value, pending, script);
    if (done !== value) onValueChange(done);
  };

  const onChange = (e: ChangeEvent<T>) => {
    const el = e.currentTarget;
    const isComposing = composing.current || (e.nativeEvent as InputEvent).isComposing === true;
    if (!enabled || isComposing) { session.current = null; onValueChange(el.value); return; }
    commit(applyEdit({ value, caret: 0, session: session.current }, el.value, el.selectionEnd ?? el.value.length, script));
  };

  const onKeyDown = (e: KeyboardEvent<T>) => {
    if (!enabled || composing.current || e.nativeEvent.isComposing) return;
    // Enter checks the answer: finish pending romaji first so the field shows what is checked.
    if (e.key === 'Enter') { finish(); return; }
    if (e.key !== 'Backspace') return;
    const el = e.currentTarget;
    const next = applyBackspace({ value, caret: 0, session: session.current }, el.selectionStart ?? 0, el.selectionEnd ?? 0, script);
    if (!next) return;
    e.preventDefault();
    commit(next);
  };

  const onCompositionStart = () => { composing.current = true; session.current = null; };
  const onCompositionEnd = () => { composing.current = false; };
  const onBlur = () => finish();

  return { ref, handlers: { onChange, onKeyDown, onCompositionStart, onCompositionEnd, onBlur } };
}

type BaseProps<T extends Field> = {
  value: string;
  onValueChange: (value: string) => void;
  lang: LangId;
  /** The expected answer, if known: a katakana answer makes the converter write katakana. */
  expected?: string;
  /** Shows the converter switch and help under the field (default true). */
  showSwitch?: boolean;
  fieldRef?: RefObject<T | null>;
};

type InputProps = BaseProps<HTMLInputElement> & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'lang'>;
type TextareaProps = BaseProps<HTMLTextAreaElement> & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'lang'>;

/** Props shared by the input and the textarea: converter events, language and accessibility attributes. */
function useFieldProps<T extends Field>(p: BaseProps<T> & { onKeyDown?: (e: KeyboardEvent<T>) => void; onBlur?: (e: FocusEvent<T>) => void; 'aria-describedby'?: string }) {
  const { state } = useApp();
  const enabled = state.settings.typingConverter;
  const script = scriptFor(p.lang, p.expected);
  const { ref, handlers: h } = useTypingConverter<T>({ value: p.value, onValueChange: p.onValueChange, script, enabled, fieldRef: p.fieldRef });
  const statusId = useId();
  const showSwitch = p.showSwitch ?? true;
  const describedBy = [p['aria-describedby'], showSwitch ? statusId : undefined].filter(Boolean).join(' ') || undefined;
  const props = {
    ref, value: p.value, lang: p.lang, autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false,
    'aria-describedby': describedBy, 'data-converter': enabled ? script : undefined,
    onChange: h.onChange,
    onKeyDown: (e: KeyboardEvent<T>) => { h.onKeyDown(e); p.onKeyDown?.(e); },
    onBlur: (e: FocusEvent<T>) => { h.onBlur(); p.onBlur?.(e); },
    onCompositionStart: h.onCompositionStart,
    onCompositionEnd: h.onCompositionEnd,
  };
  const modeSwitch = showSwitch ? <TypingModeSwitch lang={p.lang} script={script} statusId={statusId} /> : null;
  return { props, modeSwitch };
}

/**
 * A text input for answers in Japanese or Korean. With the converter on (Settings > Language), romaji turns
 * into kana and romanization into Hangul as the learner types; the line under it shows and switches the mode.
 */
export function TypingInput({ value, onValueChange, lang, expected, showSwitch, fieldRef, onKeyDown, onBlur, 'aria-describedby': describedBy, ...rest }: InputProps) {
  const { props, modeSwitch } = useFieldProps<HTMLInputElement>({ value, onValueChange, lang, expected, showSwitch, fieldRef, onKeyDown, onBlur, 'aria-describedby': describedBy });
  return <><input {...rest} {...props} />{modeSwitch}</>;
}

/** The same as TypingInput, for longer text (the journal). */
export function TypingTextarea({ value, onValueChange, lang, expected, showSwitch, fieldRef, onKeyDown, onBlur, 'aria-describedby': describedBy, ...rest }: TextareaProps) {
  const { props, modeSwitch } = useFieldProps<HTMLTextAreaElement>({ value, onValueChange, lang, expected, showSwitch, fieldRef, onKeyDown, onBlur, 'aria-describedby': describedBy });
  return <><textarea {...rest} {...props} />{modeSwitch}</>;
}
