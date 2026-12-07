import { useMemo, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dayKey, parseDayKey } from '../../lib/dates';
import { JOURNAL_MAX, findKnownWords, usedWords } from '../../lib/notebook';
import { CheckCircle, NotePencil, PencilSimpleLine, WarningCircle } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { MotionButton, RevealText } from '../../components/motion';
import type { LanguageConfig } from '../../languages/types';
import type { LangProgress } from '../../lib/types';

const TITLE: Record<string, string> = { ja: '一日一文', ko: '하루 한 문장' };

interface PromptWord { w: string; r: string; m: string }

/** Words the learner has studied (any flashcard), for highlighting. */
function knownWords(lang: LanguageConfig, p: LangProgress): string[] {
  const out = new Set<string>();
  for (const id of Object.keys(p.cards)) { const v = lang.cardView(id); if (v) out.add(v.word); }
  return [...out];
}

/** Two or three words to try today: the ones reviewed most recently, else the first words of the level. */
function promptWords(lang: LanguageConfig, p: LangProgress, level: Parameters<LanguageConfig['vocabFor']>[0]): PromptWord[] {
  const recent = Object.entries(p.cards)
    .filter(([id, c]) => c.last_review && id.startsWith('v:'))
    .sort((a, b) => (a[1].last_review! < b[1].last_review! ? 1 : -1))
    .map(([id]) => lang.cardView(id))
    .flatMap((v) => (v ? [{ w: v.word, r: v.reading, m: v.meaning }] : []));
  const pool = recent.length >= 2 ? recent : lang.vocabFor(level).slice(0, 12).map((v) => ({ w: v.w, r: v.r, m: v.m }));
  const seen = new Set<string>();
  return pool.filter((x) => (seen.has(x.w) ? false : (seen.add(x.w), true))).slice(0, 3);
}

/** A sentence with the learner's known words underlined in the accent. */
function Highlighted({ text, words, lang }: { text: string; words: string[]; lang: string }) {
  return (
    <>{findKnownWords(text, words, lang).map((s, i) => (s.word
      ? <mark key={i} className="known" title={`You know ${s.word}`}>{s.text}</mark>
      : <span key={i}>{s.text}</span>))}</>
  );
}

/**
 * Notes > Journal: one sentence a day in the target language. Suggests recently learned words, underlines the
 * known words that were used, and lists past sentences quietly by date. The first sentence of a day counts as
 * study on the record.
 */
export function JournalPage() {
  const { state } = useApp();
  const { lang, progress, updateProgress, logActivity } = useLang();
  const today = dayKey();
  const entry = progress.journal[today];
  const [draft, setDraft] = useState<string | null>(entry ? null : '');
  const [saved, setSaved] = useState(false);
  const [blank, setBlank] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const words = useMemo(() => knownWords(lang, progress), [lang, progress]);
  const prompt = useMemo(() => promptWords(lang, progress, state.settings.level), [lang, progress, state.settings.level]);
  const editing = draft !== null;
  const text = draft ?? '';
  const past = Object.entries(progress.journal).filter(([d]) => d !== today).sort((a, b) => (a[0] < b[0] ? 1 : -1));

  const insert = (w: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length, end = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, start) + w + text.slice(end)).slice(0, JOURNAL_MAX);
    setDraft(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(start + w.length, start + w.length); });
  };

  const save = () => {
    const clean = text.trim().slice(0, JOURNAL_MAX);
    if (!clean) { setBlank(true); area.current?.focus(); return; }
    const first = !progress.journal[today];
    updateProgress((p) => ({ ...p, journal: { ...p.journal, [today]: { text: clean } } }));
    if (first) logActivity({ writing: 1 });
    setDraft(null);
    setSaved(true);
  };

  const used = entry ? usedWords(entry.text, words, lang.id) : [];
  const longDate = (d: string) => parseDayKey(d).toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });

  return (
    <section className="journal">
      <PageHeader title={<>Journal <span className="title-native" lang={lang.id}>{TITLE[lang.id]}</span></>}
        sub={`One sentence a day in ${lang.name}. Short and simple is perfect: a sentence you can write beats a paragraph you cannot.`} />

      <div className="journal-today">
        <h2>{longDate(today)}</h2>
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); save(); }}>
            {prompt.length > 0 && (
              <div className="prompt-words">
                <span className="muted small" id="try-label">Try to use</span>
                <div className="row" role="group" aria-labelledby="try-label">
                  {prompt.map((p) => (
                    <button key={p.w} type="button" className="word-pill" onClick={() => insert(p.w)} title={`Insert ${p.w}`}>
                      <span lang={lang.id} className="jp">{p.w}</span>
                      <span className="muted">{p.r !== p.w && <span lang={lang.id}>{p.r} </span>}{p.m.split(/[;,]/)[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="field" htmlFor="journal-text">
              <span className="field-label">Today's sentence</span>
            </label>
            <textarea id="journal-text" ref={area} lang={lang.id} rows={3} maxLength={JOURNAL_MAX} value={text}
              onChange={(e) => { setDraft(e.target.value); setSaved(false); setBlank(false); }} aria-describedby="journal-help journal-err" aria-invalid={blank}
              placeholder={lang.id === 'ja' ? '例: 毎朝、水を飲みます。' : '예: 매일 아침 물을 마셔요.'} />
            <span className="field-help" id="journal-help">
              {lang.id === 'ja' ? 'Type with the Japanese keyboard (IME).' : 'Type with the Korean keyboard.'} {text.length} of {JOURNAL_MAX} characters. Pick a word above to insert it.
            </span>
            <div id="journal-err">
              {blank && <p className="field-error" role="alert"><WarningCircle />Write a sentence first. A few words are enough.</p>}
            </div>
            <div className="row">
              <MotionButton className="btn primary" type="submit"><NotePencil />Save sentence</MotionButton>
              {entry && <MotionButton className="btn ghost" type="button" onClick={() => setDraft(null)}>Cancel</MotionButton>}
            </div>
          </form>
        ) : entry && (
          <div className="journal-entry">
            <p className="journal-sentence" lang={lang.id}><Highlighted text={entry.text} words={words} lang={lang.id} /></p>
            <p className="muted small">
              {used.length
                ? <>You used {used.length} {used.length === 1 ? 'word' : 'words'} you know: <span lang={lang.id}>{used.join(', ')}</span>.</>
                : 'No flashcard words found in this sentence yet. That is fine: any sentence counts.'}
            </p>
            {saved && <RevealText className="feedback ok" role="status"><CheckCircle />Saved. It counts toward today's study.</RevealText>}
            <MotionButton className="btn small" onClick={() => { setDraft(entry.text); setSaved(false); }}><PencilSimpleLine />Edit</MotionButton>
          </div>
        )}
      </div>

      <div className="ruled">
        <h2>Earlier sentences</h2>
        {past.length === 0 ? (
          <EmptyState icon={<NotePencil />} title="Nothing here yet">Your sentences from earlier days will be listed here, one per day.</EmptyState>
        ) : (
          <dl className="journal-list">
            {past.map(([d, e]) => (
              <div key={d}>
                <dt>{longDate(d)}</dt>
                <dd lang={lang.id}><Highlighted text={e.text} words={words} lang={lang.id} /></dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}
