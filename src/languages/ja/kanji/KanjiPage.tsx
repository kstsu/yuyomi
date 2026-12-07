import { useMemo, useState } from 'react';
import { useApp, useLang } from '../../../lib/store';
import { KANJI, formatKun, kanjiCardId, kanjiFor, kanjiSpeakReading } from '../content';
import { JpText, PracticeButton, SpeakButton } from '../../../components/common';
import { StrokeOrder } from '../../../components/StrokeOrder';
import { DrawingCanvas } from '../../../components/DrawingCanvas';
import { JA_STROKES } from '../strokes';
import { newCard, isLearned } from '../../../lib/srs';
import type { Kanji } from '../../../lib/types';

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
      <h1>Kanji</h1>
      <div className="row">
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Kanji set">
          <option value="level">My level</option><option value="5">JLPT N5</option><option value="4">JLPT N4</option>
        </select>
        <input className="input" placeholder="Search meaning or reading" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search kanji" />
        <span className="muted">{list.length} kanji</span>
      </div>
      <div className="kana-layout">
        <div className="kanji-grid">
          {list.map((k) => (
            <button key={k.k} className={`kanji-cell jp ${sel.k === k.k ? 'sel' : ''} ${isLearned(progress.cards[kanjiCardId(k)]) ? 'learned' : ''}`}
              onClick={() => setSel(k)} aria-label={`${k.k}: ${k.meanings[0]}`}>{k.k}</button>
          ))}
        </div>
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
      <div className="row between"><span className="chip">N{k.level}</span><span className="muted small">{k.strokes} strokes</span></div>
      <div className="jp xxl">{k.k}</div>
      <p className="meaning">{k.meanings.join(', ')}</p>
      <KanjiReadings k={k} />
      <div className="row center">
        <button className="btn small" onClick={() => setMode(mode === 'view' ? 'write' : 'view')}>{mode === 'view' ? 'Practice writing' : 'Show stroke order'}</button>
        <button className="btn small primary" disabled={inDeck} onClick={() => updateProgress((p) => ({ ...p, cards: { ...p.cards, [id]: newCard() } }))}>
          {inDeck ? 'In flashcards' : 'Add to flashcards'}
        </button>
      </div>
      {mode === 'view' ? <StrokeOrder text={k.k} data={JA_STROKES} size={150} /> : <DrawingCanvas char={k.k} data={JA_STROKES} size={240} />}
      <PracticeButton text={k.k} reading={kanjiSpeakReading(k)} meaning={k.meanings[0]} />
    </aside>
  );
}

export function KanjiReadings({ k }: { k: Kanji }) {
  return (
    <div className="kanji-readings">
      <p><b>On'yomi:</b> <span className="jp">{k.on.join('、') || '—'}</span></p>
      <p><b>Kun'yomi:</b> <span className="jp">{k.kun.map(formatKun).join('、') || '—'}</span></p>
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
