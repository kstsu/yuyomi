import { useApp, useLang } from '../../lib/store';
import { ProgressBar } from '../../components/common';
import { currentStage } from './currentStage';

export function LearningPath() {
  const { state, nav } = useApp();
  const { lang, progress } = useLang();
  const cur = currentStage(lang.path, progress, state);
  return (
    <section>
      <h1>Your {lang.name} learning path</h1>
      <p className="lead">{lang.pathIntro}</p>
      <ol className="path">
        {lang.path.map((st) => {
          const p = st.progress(progress, state);
          const done = p.value >= p.max * 0.9;
          const active = st.id === cur.id;
          return (
            <li key={st.id} className={`card stage ${active ? 'active' : ''} ${done ? 'done' : ''}`} aria-current={active ? 'step' : undefined}>
              <div className="row between">
                <h2>{st.title}</h2>
                <span className={done ? 'chip ok' : active ? 'chip now' : 'chip'}>{done ? 'Done' : active ? 'You are here' : 'Later'}</span>
              </div>
              <p>{st.why}</p>
              <ProgressBar value={p.value} max={p.max} label={`${st.title} progress`} />
              <p className="muted small">{p.value} / {p.max}</p>
              {active && (
                <>
                  <h3>What to do today</h3>
                  <ul>{st.today.map((t) => <li key={t}>{t}</li>)}</ul>
                </>
              )}
              <button className={active ? 'btn primary' : 'btn'} onClick={() => nav(st.page)}>{st.cta}</button>
            </li>
          );
        })}
      </ol>
      <div className="card">
        <h2>A good daily routine (15–20 minutes)</h2>
        <ol>
          <li>Do your flashcard reviews first (they're due today for a reason).</li>
          <li>Learn a little new material: a kana row, a grammar lesson or a few kanji.</li>
          <li>Say 3–5 words aloud in Pronunciation practice.</li>
          <li>Finish with a short listening quiz.</li>
        </ol>
      </div>
    </section>
  );
}
