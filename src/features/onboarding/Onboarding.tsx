import { useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { LANGUAGES } from '../../languages';
import { Cat } from '../../components/Cat';
import { VoiceCheck } from '../../components/VoiceCheck';
import { speak } from '../../lib/tts';
import { ArrowRight, Play } from '../../components/icons';
import type { LangId, Settings } from '../../lib/types';
import { MotionButton } from '../../components/motion';

const GOALS = [
  { label: 'Casual', minutes: 10, reviews: 15, newPerDay: 5 },
  { label: 'Regular', minutes: 15, reviews: 20, newPerDay: 10 },
  { label: 'Serious', minutes: 30, reviews: 50, newPerDay: 20 },
];

export function Onboarding() {
  const { state, update, nav } = useApp();
  const { lang } = useLang();
  const [step, setStep] = useState(0);
  const s = state.settings;
  const set = (patch: Partial<Settings>) => update((st) => ({ ...st, settings: { ...st.settings, ...patch } }));
  const finish = () => { set({ onboarded: true }); nav('path'); };
  const steps = ['Language', 'Your level', 'How to learn', 'Daily goal', 'Audio check'];

  return (
    <div className="modal-backdrop below-titlebar welcome">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ob-title">
        <ol className="steps" aria-label="Progress">
          {steps.map((t, i) => <li key={t} className={i === step ? 'active' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>{t}</li>)}
        </ol>

        {step === 0 && (
          <>
            <Cat />
            <h1 id="ob-title">Welcome to yuyomi</h1>
            <p className="muted">Which language do you want to start with? You can study both, and switch at any time at the top of the window.</p>
            <div className="radio-cards">
              {LANGUAGES.map((l) => (
                <label key={l.id} className={`radio-card ${s.language === l.id ? 'sel' : ''} ${l.available ? '' : 'disabled'}`}>
                  <input type="radio" name="ob-lang" disabled={!l.available} checked={s.language === l.id} onChange={() => set({ language: l.id as LangId })} />
                  <b lang={l.id} className="lg">{l.nativeName}</b><small>{l.name}</small>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 id="ob-title">How much {lang.name} do you know?</h1>
            <div className="radio-cards">
              {lang.levels.map((l, i) => (
                <label key={l.id} className={`radio-card ${s.level === l.id ? 'sel' : ''}`}>
                  <input type="radio" name="ob-level" checked={s.level === l.id} onChange={() => set({ level: l.id, showRomaji: l.showRomanization, showFurigana: l.showReadingAid })} />
                  <b>{i === 0 ? 'Complete beginner' : l.label}</b><small>{i === 0 ? 'I can\'t read anything yet. (Recommended if unsure.)' : l.description}</small>
                </label>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 id="ob-title">How you'll learn</h1>
            <p className="lead">{lang.pathIntro}</p>
            <ol className="mini-path">
              {lang.path.map((p) => <li key={p.id}><b>{p.title}</b></li>)}
            </ol>
            <p>Each day the Today page tells you what to do next, so there is nothing to plan.</p>
          </>
        )}

        {step === 3 && (
          <>
            <h1 id="ob-title">Pick a daily goal</h1>
            <div className="radio-cards">
              {GOALS.map((g) => (
                <label key={g.label} className={`radio-card ${s.dailyGoalMinutes === g.minutes ? 'sel' : ''}`}>
                  <input type="radio" name="ob-goal" checked={s.dailyGoalMinutes === g.minutes}
                    onChange={() => set({ dailyGoalMinutes: g.minutes, dailyGoalReviews: g.reviews, newPerDay: g.newPerDay })} />
                  <b>{g.label}</b><small>{g.minutes} minutes and {g.newPerDay} new cards a day</small>
                </label>
              ))}
            </div>
            <label className="check"><input type="checkbox" checked={s.reminderEnabled} onChange={(e) => set({ reminderEnabled: e.target.checked })} /> Remind me every day</label>
            <div className="fields">
              <label className="field"><span className="field-label">Reminder time</span>
                <input type="time" value={s.reminderTime} onChange={(e) => set({ reminderTime: e.target.value })} disabled={!s.reminderEnabled} /></label>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h1 id="ob-title">Check your audio</h1>
            <p>Press play. You should hear a greeting in {lang.name}.</p>
            <div className="row"><MotionButton className="btn" onClick={() => speak(lang.pronunciationPool()[0]?.reading ?? '')}><Play />Play a greeting</MotionButton></div>
            <VoiceCheck />
            <p className="muted small">Checking your pronunciation needs a one-time download of about 160 MB. The app asks the first time you use it.</p>
          </>
        )}

        <div className="row between modal-actions">
          <MotionButton className="btn" onClick={() => (step === 0 ? finish() : setStep(step - 1))}>{step === 0 ? 'Skip' : 'Back'}</MotionButton>
          {step < steps.length - 1
            ? <MotionButton className="btn primary" onClick={() => setStep(step + 1)}>Next<ArrowRight /></MotionButton>
            : <MotionButton className="btn primary" onClick={finish}>Start learning</MotionButton>}
        </div>
      </div>
    </div>
  );
}
