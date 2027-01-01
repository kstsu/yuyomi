import { useApp } from '../../lib/store';
import type { LangId } from '../../lib/types';
import { TYPING_RULES as KO_RULES } from '../../languages/ko/romanInput';
import { CaretDown, Keyboard } from '../../components/icons';
import { Disclosure, MotionButton } from '../../components/motion';
import type { TypingScript } from './convert';

const JA_RULES: readonly { example: string; result: string; note: string }[] = [
  { example: 'kana', result: 'かな', note: 'Type romaji. It turns into hiragana as you type.' },
  { example: "konnichiha, kon'ya", result: 'こんにちは こんや', note: "Type nn or n' for ん before a vowel or y. Elsewhere one n is enough." },
  { example: 'kitte', result: 'きって', note: 'Double the consonant for a small っ.' },
  { example: 'kyou, sha', result: 'きょう しゃ', note: 'Add y or h for the small ゃ ゅ ょ.' },
  { example: 'ko-hi-', result: 'こーひー', note: 'A hyphen types the long vowel mark ー.' },
  { example: 'TEREBI', result: 'テレビ', note: 'Capital letters (Shift) type katakana.' },
];

const STATUS: Record<TypingScript, string> = {
  hiragana: 'Romaji turns into hiragana as you type.',
  katakana: 'Romaji turns into katakana as you type.',
  hangul: 'Romanization turns into Hangul as you type.',
};

/**
 * The small line under a converting field: what the converter does, a quick switch to the system keyboard
 * (the same setting as Settings > Language) and short typing rules.
 */
export function TypingModeSwitch({ lang, script, statusId }: { lang: LangId; script: TypingScript; statusId: string }) {
  const { state, update } = useApp();
  const on = state.settings.typingConverter;
  const toggle = () => update((s) => ({ ...s, settings: { ...s.settings, typingConverter: !s.settings.typingConverter } }));
  const rules = lang === 'ko' ? KO_RULES : JA_RULES;
  const language = lang === 'ko' ? 'Korean' : 'Japanese';
  return (
    <div className="typing-mode">
      <div className="typing-mode-row">
        <span className="typing-mode-status" id={statusId}>
          <Keyboard />{on ? STATUS[script] : `Type with your own ${language} keyboard.`}
        </span>
        <MotionButton type="button" className="btn small ghost" onClick={toggle}>
          {on ? 'Use my own keyboard' : 'Use the built-in converter'}
        </MotionButton>
      </div>
      {on && (
        <Disclosure className="typing-help disclosure" summary={`How to type ${language}`} caret={<CaretDown />}>
          <dl className="typing-rules">
            {rules.map((r) => (
              <div key={r.example}>
                <dt><kbd lang="en">{r.example}</kbd><span className="typing-rule-to" aria-hidden="true">→</span><span className="sr-only"> becomes </span><span lang={lang}>{r.result}</span></dt>
                <dd>{r.note}</dd>
              </div>
            ))}
          </dl>
        </Disclosure>
      )}
    </div>
  );
}
