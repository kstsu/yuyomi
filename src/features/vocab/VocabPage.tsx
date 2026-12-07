import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { JpText, PracticeButton, SpeakButton } from '../../components/common';
import { newCard } from '../../lib/srs';

const PAGE = 50;

export function VocabPage() {
  const { state } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const [scope, setScope] = useState<'level' | 'all'>('level');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const greetings = lang.pronunciationPool().filter((p) => p.text.length > 1).slice(0, 20);

  const list = useMemo(() => {
    const base = scope === 'level' ? lang.vocabFor(state.settings.level) : lang.vocab;
    const s = q.trim().toLowerCase();
    if (!s) return base;
    const native = lang.toNativeInput(s);
    return base.filter((v) => v.w.includes(s) || v.r.includes(native) || v.m.toLowerCase().includes(s));
  }, [lang, scope, q, state.settings.level]);
  const shown = list.slice(page * PAGE, page * PAGE + PAGE);
  const examLabel = (n: number) => lang.exams.find((e) => e.rank === n)?.label ?? String(n);

  return (
    <section>
      <h1>Vocabulary</h1>
      <details className="card" open={state.settings.level === 'beginner'}>
        <summary><h2 className="inline">Greetings & first phrases</h2></summary>
        <div className="phrase-list">
          {greetings.map((g) => (
            <div key={g.text} className="row"><span className="jp lg" lang={lang.id}>{g.text}</span>
              {state.settings.showRomaji && <span className="romaji">{lang.romanize(g.reading)}</span>}
              <span className="muted">{g.meaning}</span><SpeakButton text={g.reading} /></div>
          ))}
        </div>
      </details>
      <div className="row">
        <select value={scope} onChange={(e) => { setScope(e.target.value as 'level' | 'all'); setPage(0); }} aria-label="Word set">
          <option value="level">My level</option><option value="all">All levels</option>
        </select>
        <input className="input" placeholder="Search word, reading or meaning" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Search vocabulary" />
        <span className="muted">{list.length} words</span>
      </div>
      <table className="vocab-table">
        <caption className="sr-only">{lang.name} vocabulary: word, meaning, {lang.examName} level and actions</caption>
        <thead><tr><th>Word</th><th>Meaning</th><th>{lang.examName}</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {shown.map((v) => {
            const id = lang.vocabCardId(v);
            return (
              <tr key={v.id}>
                <td lang={lang.id}><JpText w={v.w} r={v.r} /></td>
                <td>{v.m}{v.ex && <div className="muted small" lang={lang.id}>{v.ex.s} — {v.ex.en}</div>}</td>
                <td><span className="chip">{examLabel(v.level)}</span></td>
                <td className="actions">
                  <SpeakButton text={v.r} nativeKey={v.w} />
                  <PracticeButton text={v.w} reading={v.r} meaning={v.m} />
                  <button className="btn small" disabled={!!progress.cards[id]} onClick={() => updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: newCard() } }))}>
                    {progress.cards[id] ? 'In deck' : 'Learn'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row center">
        <button className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Prev</button>
        <span className="muted">Page {page + 1} / {Math.max(1, Math.ceil(list.length / PAGE))}</span>
        <button className="btn small" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)}>Next ›</button>
      </div>
    </section>
  );
}
