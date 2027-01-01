import { useApp } from '../../lib/store';

const MODES = [
  { on: true, title: 'Type with the built-in converter', desc: 'Romaji turns into kana (kana → かな) and romanization into Hangul (hangeul → 한글) as you type. Nothing to install.' },
  { on: false, title: 'Use my own Japanese or Korean keyboard', desc: 'For the Windows Japanese IME or Korean keyboard. Answers are typed exactly as your keyboard writes them.' },
] as const;

/** Settings > Language: the converter used in answer fields, also switchable under each field. */
export function TypingSettings() {
  const { state, update } = useApp();
  const on = state.settings.typingConverter;
  const set = (typingConverter: boolean) => update((s) => ({ ...s, settings: { ...s.settings, typingConverter } }));
  return (
    <div className="section form">
      <h2>Typing</h2>
      <p className="section-desc">How you type answers in Japanese or Korean, for example in listening and conjugation practice and in the journal.</p>
      <div className="radio-cards" role="radiogroup" aria-label="Typing">
        {MODES.map((m) => (
          <label key={String(m.on)} className={`radio-card ${on === m.on ? 'sel' : ''}`}>
            <input type="radio" name="typing" checked={on === m.on} onChange={() => set(m.on)} />
            <b>{m.title}</b><small>{m.desc}</small>
          </label>
        ))}
      </div>
    </div>
  );
}
