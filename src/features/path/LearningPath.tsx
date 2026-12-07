import { Check } from '../../components/icons';
import { useApp, useLang } from '../../lib/store';
import { PageHeader, ProgressBar } from '../../components/common';
import { currentStage } from './currentStage';
import { MotionButton } from '../../components/motion';

export function LearningPath() {
  const { state, nav } = useApp();
  const { lang, progress } = useLang();
  const cur = currentStage(lang.path, progress, state);
  return (
    <section>
      <PageHeader title={`Your ${lang.name} learning path`} sub={lang.pathIntro} />
      <ol className="path">
        {lang.path.map((st, n) => {
          const p = st.progress(progress, state);
          const done = p.value >= p.max * 0.9;
          const active = st.id === cur.id;
          return (
            <li key={st.id} className={`card stage ${active ? 'active' : ''} ${done ? 'done' : ''}`} aria-current={active ? 'step' : undefined}>
              <span className="stage-mark" aria-hidden="true">{done ? <Check /> : n + 1}</span>
              <div>
                <div className="row between">
                  <h2>{st.title.replace(/^\d+\.\s*/, '')}</h2>
                  <span className={done ? 'chip ok' : active ? 'chip now' : 'chip'}>{done ? 'Done' : active ? 'You are here' : 'Later'}</span>
                </div>
                <p>{st.why}</p>
                <div className="progress-line">
                  <ProgressBar value={p.value} max={p.max} label={`${st.title} progress`} />
                  <span>{p.value} of {p.max}</span>
                </div>
                {active && (
                  <>
                    <h3>What to do today</h3>
                    <ul>{st.today.map((t) => <li key={t}>{t}</li>)}</ul>
                  </>
                )}
                <MotionButton className={active ? 'btn primary' : 'btn small'} onClick={() => nav(st.page)}>{st.cta}</MotionButton>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="card prose">
        <h2>A good daily routine (15-20 minutes)</h2>
        <ol>
          <li>Do your flashcard reviews first. They are due today for a reason.</li>
          <li>Learn a little new material: a kana row, a grammar lesson or a few kanji.</li>
          <li>Say 3-5 words aloud in Pronunciation practice.</li>
          <li>Finish with a short listening quiz.</li>
        </ol>
      </div>
    </section>
  );
}
