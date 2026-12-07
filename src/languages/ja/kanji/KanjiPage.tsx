import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../../lib/store';
import { KANJI, formatKun, kanjiCardId, kanjiFor, kanjiSpeakReading } from '../content';
import { MagnifyingGlass, Plus, Check, PencilSimpleLine, Play } from '../../../components/icons';
import { EmptyState, JpText, PageHeader, PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { JA_STROKES } from '../strokes';
import { newCard, isLearned } from '../../../lib/srs';
import type { Kanji } from '../../../lib/types';
import { MotionButton } from '../../../components/motion';
import { Select } from '../../../components/Select';

export function KanjiPage() {
  const { state } = useApp();
  const { progress } = useLang();
  const [filter, setFilter] = useState<'level' | '5' | '4'>('level');
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const base = filter === 'level' ? kanjiFor(state.settings.level) : KANJI.filter((k) => k.level === Number(filter));
    const s = q.trim().toLowerCase();
    return s ? base.filter((k) => k.k === s || k.meanings.some((m) => m.toLowerCase().includes(s)) || k.on.includes(s) || k.kun.some((r) => r.replace(/[.-]/g, '') === s)) : base;
  }, [filter, q, state.settings.level]);
  const [sel, setSel] = useState<Kanji>(list[0] ?? KANJI[0]);

  return (
    <section>
      <PageHeader title="Kanji" sub="Characters that carry meaning. Pick one to see its readings, example words and stroke order." />
      <div className="toolbar">
        <div className="field">
          <span className="field-label" id="kanji-filter-label">Show</span>
          <Select value={filter} onChange={setFilter} aria-labelledby="kanji-filter-label"
            options={[{ value: 'level', label: 'My level' }, { value: '5', label: 'JLPT N5' }, { value: '4', label: 'JLPT N4' }]} />
        </div>
        <label className="field grow">
          <span className="field-label">Search</span>
          <input className="input" type="search" placeholder="Meaning or reading, for example: water" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <span className="muted small count">{list.length} kanji</span>
      </div>
      <div className="kana-layout">
        {list.length === 0 ? (
          <EmptyState icon={<MagnifyingGlass />} title="No kanji match your search">Try an English meaning such as "water", or a reading in hiragana.</EmptyState>
        ) : (
        <div className="kanji-grid">
          {list.map((k) => (
            <MotionButton key={k.k} className={`kanji-cell jp ${sel.k === k.k ? 'sel' : ''} ${isLearned(progress.cards[kanjiCardId(k)]) ? 'learned' : ''}`}
              onClick={() => setSel(k)} aria-label={`${k.k}: ${k.meanings[0]}`} aria-pressed={sel.k === k.k} lang="ja">{k.k}</MotionButton>
          ))}
        </div>
        )}
        <KanjiDetail k={sel} />
      </div>
    </section>
  );
}

function KanjiDetail({ k }: { k: Kanji }) {
  const { progress, updateProgress } = useLang();
  const [mode, setMode] = useState<'view' | 'write'>('view');
  const id = kanjiCardId(k);
  const inDeck = !!progress.cards[id];
  return (
    <aside className="card kana-detail">
      <div className="row between"><span className="chip">JLPT N{k.level}</span><span className="muted small">{k.strokes} strokes</span></div>
      <div className="glyph" lang="ja">{k.k}</div>
      <p className="meaning">{k.meanings.join(', ')}</p>
      <KanjiReadings k={k} />
      <div className="row center">
        <MotionButton className="btn small" onClick={() => setMode(mode === 'view' ? 'write' : 'view')}>{mode === 'view' ? <><PencilSimpleLine />Practice writing</> : <><Play />Show stroke order</>}</MotionButton>
        <MotionButton className="btn small primary" disabled={inDeck} onClick={() => updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: newCard() } }))}>
          {inDeck ? <><Check />In flashcards</> : <><Plus />Add to flashcards</>}
        </MotionButton>
      </div>
      {mode === 'view' ? <StrokeOrder text={k.k} data={JA_STROKES} size={150} /> : <DrawingCanvas char={k.k} data={JA_STROKES} size={240} />}
      <PracticeButton text={k.k} reading={kanjiSpeakReading(k)} meaning={k.meanings[0]} />
    </aside>
  );
}

export function KanjiReadings({ k }: { k: Kanji }) {
  return (
    <div className="kanji-readings">
      <p><b>On'yomi:</b> {k.on.length ? <span className="jp" lang="ja">{k.on.join('、')}</span> : <span className="muted">none</span>}</p>
      <p><b>Kun'yomi:</b> {k.kun.length ? <span className="jp" lang="ja">{k.kun.map(formatKun).join('、')}</span> : <span className="muted">none</span>}</p>
      {k.examples.length > 0 && <h3>Example words</h3>}
      {k.examples.map((e) => (
        <div key={e.w} className="example-word"><JpText w={e.w} r={e.r} /><span className="muted">{e.m}</span><SpeakButton text={e.r} nativeKey={e.w} /></div>
      ))}
    </div>
  );
}

export function KanjiCardExtra({ k }: { k: Kanji }) {
  return (
    <>
      <KanjiReadings k={k} />
      <StrokeOrder text={k.k} data={JA_STROKES} size={110} />
    </>
  );
}
