import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useLang } from '../../lib/store';
import { dayKey, formatLong, parseDayKey } from '../../lib/dates';
import { PlayCancelled, speakAndWait, stopPlayback } from '../../lib/tts';
import { playSound } from '../../lib/sounds';
import { isInStudy, withNewCard } from '../../lib/cards';
import { vocabCardId } from '../../languages/cardIds';
import type { Vocab } from '../../lib/types';
import { VoiceCheck } from '../../components/VoiceCheck';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';
import { CaretLeft, Check, Play, Plus, SealCheck, SpeakerHigh, Stop, WarningCircle } from '../../components/icons';
import { WordPopover } from './WordPopover';
import {
  finishStory, isStudied, levelLabel, readiness, romanizeSentence, rubyParts, spokenText,
  type Story, type StorySentence, type StoryToken,
} from './stories';

interface OpenWord { key: string; el: HTMLElement; token: StoryToken & { v: string } }

/** A token with its furigana over the kanji only (when furigana are on). */
function TokenText({ token, furigana }: { token: StoryToken; furigana: boolean }) {
  if (!furigana || !token.r) return <>{token.t}</>;
  return <>{rubyParts(token.t, token.r).map((p, i) => (p.rt ? <ruby key={i}>{p.text}<rt>{p.rt}</rt></ruby> : <Fragment key={i}>{p.text}</Fragment>))}</>;
}

/** Splits tokens at spaces, so a Korean word and its particle never break across lines. */
function chunks(tokens: StoryToken[]): StoryToken[][] {
  const out: StoryToken[][] = [[]];
  for (const t of tokens) {
    if (t.t === ' ') out.push([]);
    else out[out.length - 1]!.push(t);
  }
  return out.filter((c) => c.length > 0);
}

export function StoryReader({ story, onBack }: { story: Story; onBack: () => void }) {
  const { state, nav } = useApp();
  const { lang, progress, updateProgress } = useLang();
  const isJa = lang.id === 'ja';
  const [furigana, setFurigana] = useState(state.settings.showFurigana);
  const [romaji, setRomaji] = useState(state.settings.showRomaji);
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  const [playing, setPlaying] = useState<{ index: number; whole: boolean } | null>(null);
  const [audioErr, setAudioErr] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenWord | null>(null);
  const run = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const sentenceEls = useRef<(HTMLLIElement | null)[]>([]);

  const vocab = useMemo(() => new Map(lang.vocab.map((v) => [v.id, v])), [lang.vocab]);
  const ready = readiness(story, progress.cards);
  const level = levelLabel(lang.id, story.level);
  const today = dayKey();
  const readOn = progress.read?.[story.id];

  // Opening a story starts at its title; leaving it silences anything still playing.
  useEffect(() => { heading.current?.focus(); }, []);
  useEffect(() => () => { run.current++; stopPlayback(); }, []);
  useEffect(() => {
    if (playing?.whole) sentenceEls.current[playing.index]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [playing]);

  /** Plays sentences [from, to) one after another; any newer play or Stop ends the run. */
  const playRange = useCallback(async (from: number, to: number, whole: boolean) => {
    const id = ++run.current;
    setAudioErr(null);
    try {
      for (let i = from; i < to; i++) {
        const s = story.sentences[i]!;
        setPlaying({ index: i, whole });
        await speakAndWait(spokenText(lang.id, s), s.s);
        if (run.current !== id) return;
      }
    } catch (e) {
      if (!(e instanceof PlayCancelled) && run.current === id) setAudioErr(String((e as Error)?.message ?? e));
    } finally {
      if (run.current === id) setPlaying(null);
    }
  }, [lang.id, story.sentences]);

  const stop = () => { run.current++; stopPlayback(); setPlaying(null); };

  const playWord = (v: Vocab) => {
    const view = lang.cardView(vocabCardId(v));
    run.current++;
    setPlaying(null);
    setAudioErr(null);
    speakAndWait(view?.speak ?? v.w, view?.speakKey ?? v.w).catch((e: unknown) => {
      if (!(e instanceof PlayCancelled)) setAudioErr(String((e as Error)?.message ?? e));
    });
  };

  const toggleTranslation = (i: number) => setShown((prev) => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  const openRef = useRef<OpenWord | null>(null);
  useEffect(() => { openRef.current = open; }, [open]);
  const closeWord = useCallback((returnFocus: boolean) => {
    if (returnFocus) openRef.current?.el.focus();
    setOpen(null);
  }, []);

  const finish = () => {
    updateProgress((p) => finishStory(p, story.id, dayKey()));
    playSound('goal');
  };

  /** `start` is the index of tokens[0] in its sentence, so every word has one key (`sentence-token`) for the popover. */
  const renderTokens = (tokens: StoryToken[], si: number, start: number) => tokens.map((t, k) => {
    const key = `${si}-${start + k}`;
    if (!t.v || !vocab.has(t.v)) return <span key={key}><TokenText token={t} furigana={furigana && isJa} /></span>;
    const token = t as StoryToken & { v: string };
    return (
      <MotionButton key={key} kind="tab" type="button" className={`story-word${open?.key === key ? ' is-open' : ''}`}
        aria-haspopup="dialog" aria-expanded={open?.key === key}
        onClick={(e) => { const el = e.currentTarget; setOpen((cur) => (cur?.key === key ? null : { key, el, token })); }}>
        <TokenText token={t} furigana={furigana && isJa} />
      </MotionButton>
    );
  });

  const sentenceLine = (s: StorySentence, si: number) => {
    const groups = s.tokens.some((t) => t.t === ' ') ? chunks(s.tokens) : [s.tokens];
    let offset = 0;
    return groups.map((g, gi) => {
      // Token indexes stay those of the whole sentence, so each word keeps one stable key.
      const start = s.tokens.indexOf(g[0]!, offset);
      offset = start + g.length;
      const nodes = renderTokens(g, si, start);
      return groups.length > 1
        ? <Fragment key={gi}>{gi > 0 && ' '}<span className="story-chunk">{nodes}</span></Fragment>
        : <Fragment key={gi}>{nodes}</Fragment>;
    });
  };

  const openVocab = open ? vocab.get(open.token.v) : undefined;

  return (
    <section className="story">
      <MotionButton className="btn small ghost back-link" onClick={onBack}><CaretLeft />All stories</MotionButton>
      <header className="page-head story-head">
        <div>
          <h1 ref={heading} tabIndex={-1} lang={lang.id} className="story-title">
            {story.title.map((t, i) => <TokenText key={i} token={t} furigana={furigana && isJa} />)}
          </h1>
          <p>{story.en}</p>
          <p className="story-meta"><span className="chip">{level.name} ({level.exam})</span><span>You know {ready.pct}% of these words ({ready.known} of {ready.total})</span></p>
        </div>
      </header>

      <VoiceCheck />
      <div className="story-tools" role="group" aria-label="Reading options">
        {playing?.whole
          ? <MotionButton className="btn primary" onClick={stop}><Stop />Stop</MotionButton>
          : <MotionButton className="btn primary" onClick={() => void playRange(0, story.sentences.length, true)}><Play />Play the story</MotionButton>}
        <div className="story-toggles">
          {isJa && (
            <MotionButton kind="tab" type="button" className="btn small toggle" aria-pressed={furigana} onClick={() => setFurigana((v) => !v)}>
              {furigana && <Check />}Furigana
            </MotionButton>
          )}
          <MotionButton kind="tab" type="button" className="btn small toggle" aria-pressed={romaji} onClick={() => setRomaji((v) => !v)}>
            {romaji && <Check />}{isJa ? 'Romaji' : 'Romanization'}
          </MotionButton>
        </div>
      </div>
      {audioErr && (
        <div className="banner error" role="alert">
          <WarningCircle />
          <span className="banner-body">This could not be played: {audioErr}</span>
          <MotionButton className="btn small" onClick={() => nav('settings')}>Audio settings</MotionButton>
          <MotionButton className="btn small ghost" onClick={() => setAudioErr(null)}>Dismiss</MotionButton>
        </div>
      )}

      <ol className="story-text" lang={lang.id}>
        {story.sentences.map((s, si) => {
          const isPlaying = playing?.index === si;
          return (
            <li key={si} ref={(el) => { sentenceEls.current[si] = el; }} className={`story-sentence${isPlaying ? ' is-playing' : ''}`}
              aria-current={isPlaying ? 'true' : undefined}>
              <p className="story-line jp">{sentenceLine(s, si)}</p>
              {romaji && <p className="romaji story-romaji" lang="en">{romanizeSentence(lang.id, s, lang.romanize)}</p>}
              <div className="story-actions" lang="en">
                <MotionButton type="button" className="icon-btn" aria-label={`Play sentence ${si + 1}`} title="Play this sentence"
                  onClick={() => void playRange(si, si + 1, false)}>
                  <SpeakerHigh />
                </MotionButton>
                <MotionButton type="button" className="btn small ghost" aria-expanded={shown.has(si)} onClick={() => toggleTranslation(si)}>
                  {shown.has(si) ? 'Hide translation' : 'Show translation'}
                </MotionButton>
              </div>
              <AnimatePresence initial={false}>
                {shown.has(si) && <Reveal key="en" className="story-en" lang="en">{s.en}</Reveal>}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>

      <div className="story-end">
        {readOn === today ? (
          <p className="quiet-line" role="status"><SealCheck />Story finished. It counts toward today's study.</p>
        ) : (
          <>
            <MotionButton className="btn primary" onClick={finish}><Check />I finished this story</MotionButton>
            {readOn && <p className="muted small">You last read it on {formatLong(parseDayKey(readOn))}.</p>}
          </>
        )}
      </div>

      {open && openVocab && (
        <WordPopover key={open.key} anchor={open.el} onClose={closeWord}
          heading={<WordHeading v={openVocab} langId={lang.id} />}>
          <WordCard v={openVocab} written={open.token.t} romaji={romaji} onPlay={() => playWord(openVocab)}
            onAdd={(cardId) => updateProgress((p) => withNewCard(p, cardId))}
            studied={isStudied(progress.cards[vocabCardId(openVocab)])}
            inCards={Object.hasOwn(progress.cards, vocabCardId(openVocab))}
            inStudy={isInStudy(lang.decks, state.settings.level, vocabCardId(openVocab))} />
        </WordPopover>
      )}
    </section>
  );
}

function WordHeading({ v, langId }: { v: Vocab; langId: string }) {
  return (
    <>
      <span className="word-pop-word jp" lang={langId}>{v.w}</span>
      {v.r !== v.w && <span className="jp muted" lang={langId}>{v.r}</span>}
    </>
  );
}

function WordCard({ v, written, romaji, onPlay, onAdd, studied, inCards, inStudy }: {
  v: Vocab; written: string; romaji: boolean; onPlay: () => void; onAdd: (cardId: string) => void;
  studied: boolean; inCards: boolean; inStudy: boolean;
}) {
  const { lang } = useLang();
  const [added, setAdded] = useState(false);
  const status = useRef<HTMLSpanElement>(null);
  const cardId = vocabCardId(v);
  const exam = lang.id === 'ja' ? `JLPT N${v.level}` : levelLabel(lang.id, v.level).exam;
  // The Add button is replaced by a status line: keep focus inside the popover.
  useEffect(() => { if (added) status.current?.focus(); }, [added]);

  return (
    <div className="word-pop-body">
      {romaji && <p className="romaji">{lang.romanize(v.r.split(/[;(]/)[0]!.trim())}</p>}
      <p className="word-pop-meaning">{v.m}</p>
      {written !== v.w && <p className="muted small">In this story: <span className="jp" lang={lang.id}>{written}</span></p>}
      <p className="word-pop-meta">
        <span className="chip">{exam}</span>
        {studied && <span className="chip ok"><Check />Studied</span>}
      </p>
      <div className="row">
        <MotionButton type="button" className="icon-btn" aria-label={`Play audio: ${v.w}`} title="Play audio" onClick={onPlay}><SpeakerHigh /></MotionButton>
        {added ? (
          <span ref={status} tabIndex={-1} className="small word-pop-have" role="status"><Check />Added to your cards</span>
        ) : inCards ? (
          <span className="muted small word-pop-have"><Check />In your cards</span>
        ) : (
          <MotionButton type="button" className="btn small" onClick={() => { onAdd(cardId); setAdded(true); }}><Plus />Add to my cards</MotionButton>
        )}
      </div>
      {added && !inStudy && <p className="muted small">Flashcards shows it once your level in Settings includes {exam}.</p>}
    </div>
  );
}
