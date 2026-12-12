import { useEffect, useMemo, useState } from 'react';
import { useApp, useLang, type NavParams } from '../../lib/store';
import { CaretDown, CaretLeft, CaretRight, Check, MagnifyingGlass, Plus, Question } from '../../components/icons';
import { EmptyState, JpText, PageHeader, PracticeButton, SpeakButton } from '../../components/common';
import { newCard } from '../../lib/srs';
import { Disclosure, MotionButton } from '../../components/motion';
import { PitchAccent } from '../pitch/PitchAccent';
import { Select } from '../../components/Select';

const PAGE = 50;

export function VocabPage() {
  const { state, params, nav } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const [scope, setScope] = useState<'level' | 'all'>('level');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  // Coming from search: show the page that holds the word and mark it. (Adjusting state while rendering, so there is no flash of the wrong page.)
  const [hit, setHit] = useState<string | null>(null);
  const [arrival, setArrival] = useState<NavParams | null>(null);
  if (params.vocabId && arrival !== params) {
    setArrival(params);
    const inLevel = lang.vocabFor(state.settings.level).findIndex((v) => v.id === params.vocabId);
    const inAll = lang.vocab.findIndex((v) => v.id === params.vocabId);
    if (inAll >= 0) {
      setQ('');
      setHit(params.vocabId);
      setScope(inLevel >= 0 ? 'level' : 'all');
      setPage(Math.floor((inLevel >= 0 ? inLevel : inAll) / PAGE));
    }
  }
  useEffect(() => {
    if (!arrival?.vocabId) return;
    const row = document.getElementById(`vocab-${arrival.vocabId}`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'center' });
  }, [arrival]);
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
      <PageHeader title="Vocabulary" sub="Every word for your level. Listen to it, practice saying it, or add it to your flashcards." />
      <Disclosure className="card disclosure" defaultOpen={state.settings.level === 'beginner'} summary={<h2>Greetings and first phrases</h2>} caret={<CaretDown />}>
        <div className="phrase-list">
          {greetings.map((g) => (
            <div key={g.text} className="phrase">
              <span><span className="jp" lang={lang.id}>{g.text}</span>{state.settings.showRomaji && <span className="romaji"> {lang.romanize(g.reading)}</span>}</span>
              <SpeakButton text={g.reading} />
              <span className="muted">{g.meaning}</span>
            </div>
          ))}
        </div>
      </Disclosure>
      <div className="toolbar">
        <div className="field">
          <span className="field-label" id="vocab-scope-label">Show</span>
          <Select value={scope} onChange={(v) => { setScope(v); setPage(0); setHit(null); }} aria-labelledby="vocab-scope-label"
            options={[{ value: 'level', label: 'My level' }, { value: 'all', label: 'All levels' }]} />
        </div>
        <label className="field grow">
          <span className="field-label">Search</span>
          <input className="input" type="search" placeholder="Word, reading or English meaning" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); setHit(null); }} />
        </label>
        <span className="muted small count">{list.length} words</span>
        {lang.id === 'ja' && state.settings.showPitch && (
          <button type="button" className="pitch-help" onClick={() => nav('help')}><Question />What is the line over words?</button>
        )}
      </div>
      {list.length === 0 ? (
        <EmptyState icon={<MagnifyingGlass />} title="No words match your search"
          actions={scope === 'level' ? <MotionButton className="btn" onClick={() => { setScope('all'); setPage(0); }}>Search all levels</MotionButton> : undefined}>
          Try an English meaning, romaji or a shorter part of the word.
        </EmptyState>
      ) : (<>
      <table className="vocab-table">
        <caption className="sr-only">{lang.name} vocabulary: word, meaning, {lang.examName} level and actions</caption>
        <thead><tr><th>Word</th><th>Meaning</th><th>{lang.examName}</th><th><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {shown.map((v) => {
            const id = lang.vocabCardId(v);
            return (
              <tr key={v.id} id={`vocab-${v.id}`} tabIndex={-1} className={v.id === hit ? 'found' : undefined} aria-current={v.id === hit ? 'true' : undefined}>
                <td lang={lang.id}><JpText w={v.w} r={v.r} /><PitchAccent id={v.id} reading={v.r} /></td>
                <td>{v.m}{v.ex && <div className="muted small"><span lang={lang.id}>{v.ex.s}</span> {v.ex.en}</div>}</td>
                <td><span className="chip">{examLabel(v.level)}</span></td>
                <td className="actions">
                  <SpeakButton text={v.r} nativeKey={v.w} />
                  <PracticeButton text={v.w} reading={v.r} meaning={v.m} compact />
                  <MotionButton className="btn small" disabled={!!progress.cards[id]} onClick={() => updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: newCard() } }))}>
                    {progress.cards[id] ? <><Check />In flashcards</> : <><Plus />Add to flashcards</>}
                  </MotionButton>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="pager">
        <MotionButton className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)}><CaretLeft />Previous</MotionButton>
        <span className="muted small num">Page {page + 1} of {Math.max(1, Math.ceil(list.length / PAGE))}</span>
        <MotionButton className="btn small" disabled={(page + 1) * PAGE >= list.length} onClick={() => setPage(page + 1)}>Next<CaretRight /></MotionButton>
      </div>
      </>)}
    </section>
  );
}
