import { useEffect, useRef, useState } from 'react';
import type { Kanji, LangId, Vocab } from '../lib/types';
import { waitForSettings, type Requester } from '../lib/miniProtocol';
import { MotionButton, Reveal } from '../components/motion';
import { Check, Plus, SpeakerHigh, WarningCircle } from '../components/icons';
import { OS } from '../lib/platform';
import { buildDictionary, entryKey, lookUp, type Dictionary, type Entry } from './lookup';
import { configureSpeech, say } from './speech';
import type { MiniMode, Notice, Problem } from './native';

/** Loaded only while the window is open; the window is destroyed afterwards, which frees it. */
const DICTIONARY: Record<LangId, () => Promise<Dictionary>> = {
  ja: () => Promise.all([import('../data/ja/vocab.json'), import('../data/ja/kanji.json'), import('../data/ja/lookup.tsv?raw')])
    .then(([v, k, more]) => buildDictionary('ja', v.default as Vocab[], k.default as Kanji[], more.default)),
  ko: () => Promise.all([import('../data/ko/vocab.json'), import('../data/ko/lookup.tsv?raw')])
    .then(([v, more]) => buildDictionary('ko', v.default as Vocab[], [], more.default)),
};

const PROBLEM_TEXT: Record<Problem, string> = {
  'no-selection': 'Nothing was selected. Select a word in any app, then press the hotkey again.',
  'empty-clipboard': 'The clipboard has no text. Copy a Japanese or Korean word and try again.',
  'clipboard-busy': 'Another app is using the clipboard right now. Try again in a moment.',
  'clipboard-kept': 'Your clipboard holds something yuyomi cannot put back (like a large file or picture), so it did not copy the selection. Copy the word yourself and use Look up clipboard in the tray menu.',
  'terminal': OS === 'mac'
    ? 'There is no copied text. Copy a word with ⌘C first, then press the hotkey.'
    : 'yuyomi does not press Ctrl+C in a terminal, because that can stop the running program. Copy the word first, then press the hotkey again.',
  'unsupported': 'Look up is not available on this system.',
};

const NOTICE_TEXT: Record<Notice, string> = {
  'from-terminal': OS === 'mac' ? 'This is what you copied last.' : 'In a terminal yuyomi does not press Ctrl+C, so this is what you copied last.',
  'clipboard-not-restored': 'Your clipboard could not be put back. It now holds the selected text.',
};

/** A warning stands out; a plain note stays quiet. */
function NoticeLine({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  if (notice === 'clipboard-not-restored') return <p className="mini-problem small" role="alert"><WarningCircle />{NOTICE_TEXT[notice]}</p>;
  return <p className="muted small" role="status">{NOTICE_TEXT[notice]}</p>;
}

type Lookup = Extract<MiniMode, { mode: 'lookup' }>;
type AddState = 'idle' | 'saving' | 'added' | 'have' | { error: string };

export function LookupView({ mode, connect }: { mode: MiniMode; connect: () => Promise<Requester> }) {
  if (mode.mode === 'lookupProblem') {
    return (
      <div className="mini-body mini-center">
        <p className="mini-problem" role="alert"><WarningCircle />{PROBLEM_TEXT[mode.problem]}</p>
        <NoticeLine notice={mode.notice} />
      </div>
    );
  }
  if (mode.mode !== 'lookup') return null;
  if (!mode.lang) {
    return (
      <div className="mini-body mini-center">
        <p className="mini-query">{mode.text}</p>
        <p className="muted">This does not look like Japanese or Korean. Select a word written in kana, kanji or hangul.</p>
        <NoticeLine notice={mode.notice} />
      </div>
    );
  }
  return <Results key={`${mode.lang}:${mode.text}`} mode={mode} lang={mode.lang} connect={connect} />;
}

function Results({ mode, lang, connect }: { mode: Lookup; lang: LangId; connect: () => Promise<Requester> }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adds, setAdds] = useState<Record<string, AddState>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const requester = useRef<Requester | null>(null);
  const [link, setLink] = useState<'connecting' | 'ready' | 'failed'>('connecting');

  useEffect(() => {
    let cancelled = false;
    DICTIONARY[lang]()
      .then((dictionary) => {
        if (cancelled) return;
        const found = lookUp(dictionary, mode.text, mode.candidates);
        setEntries(found);
        if (found.length === 0) return;
        return connect().then(async (r) => {
          requester.current = r;
          if (!cancelled) setLink('ready');
          const { settings, lang: appLang, ttsLocale } = await waitForSettings(r, 4000, 1500);
          if (cancelled) return;
          configureSpeech(settings, appLang, ttsLocale);
          const { ids } = await r.request({ kind: 'has', lang, cardIds: found.flatMap((e) => e.card?.id ?? []) });
          if (!cancelled) setAdds(Object.fromEntries(ids.map((id) => [id, 'have' as const])));
        }).catch((e: unknown) => {
          if (!cancelled) setLink((l) => (l === 'connecting' ? 'failed' : l));
          console.warn('mini: could not reach yuyomi', e);
        });
      })
      .catch((e: unknown) => { if (!cancelled) setLoadError(String((e as Error)?.message ?? e)); });
    return () => { cancelled = true; };
  }, [lang, mode.text, mode.candidates, connect]);

  const add = async (cardId: string) => {
    if (!requester.current) { setAdds((a) => ({ ...a, [cardId]: { error: 'yuyomi did not answer. Open it and try again.' } })); return; }
    setAdds((a) => ({ ...a, [cardId]: 'saving' }));
    try {
      const r = await requester.current.request({ kind: 'add', lang, cardId });
      setAdds((a) => ({ ...a, [cardId]: r.added ? 'added' : 'have' }));
      if (r.added && r.inStudy === false) setNotice('Added. Flashcards shows it once your level in Settings includes it.');
      else if (r.added && r.inStudy === null) setNotice('Added to your other language. Switch to it in yuyomi to study it.');
    } catch (err) {
      setAdds((a) => ({ ...a, [cardId]: { error: String((err as Error)?.message ?? err) } }));
    }
  };

  return (
    <div className="mini-body mini-lookup">
      <p className="mini-query" lang={lang}>{mode.text}{mode.truncated && <span className="muted small"> (shortened)</span>}</p>
      <NoticeLine notice={mode.notice} />
      {loadError && <p className="mini-problem" role="alert"><WarningCircle />The word list could not be loaded: {loadError}</p>}
      {entries === null && !loadError && <p className="muted" role="status">Looking it up…</p>}
      {entries?.length === 0 && <p className="muted" role="status">yuyomi does not know this word. It knows common words, but not names, slang or rare words.</p>}
      {entries && entries.length > 0 && (
        <ul className="mini-results" aria-label="Results">
          {entries.map((e, i) => {
            const { card } = e;
            const st = (card && adds[card.id]) ?? 'idle';
            return (
              <li key={entryKey(e)} className="mini-result"><Reveal transition={{ delay: i * 0.03 }}>
                <div className="mini-result-head">
                  <span className="mini-word jp" lang={lang}>{e.word}</span>
                  {e.reading && e.reading !== e.word && <span className="jp muted" lang={lang}>{e.reading}</span>}
                  {card && <span className="chip">{card.level}</span>}
                </div>
                <p className="mini-meaning small">{e.meaning}</p>
                <div className="row">
                  <MotionButton className="icon-btn" aria-label={`Play audio: ${e.word}`} title="Play audio"
                    onClick={() => { void say(lang, e.speak, e.speakKey ?? e.word).then((err) => setNotice(err)); }}>
                    <SpeakerHigh />
                  </MotionButton>
                  {card && (st === 'have' ? (
                    <span className="muted small mini-have"><Check />In your cards</span>
                  ) : st === 'added' ? (
                    <span className="small mini-have"><Check />Added to your cards</span>
                  ) : (
                    <MotionButton className="btn small" disabled={st === 'saving' || link === 'connecting'} onClick={() => void add(card.id)}><Plus />Add to my cards</MotionButton>
                  ))}
                </div>
                {typeof st === 'object' && <p className="mini-problem small" role="alert"><WarningCircle />{st.error}</p>}
              </Reveal></li>
            );
          })}
        </ul>
      )}
      {notice && <p className="muted small" role="status">{notice}</p>}
    </div>
  );
}
