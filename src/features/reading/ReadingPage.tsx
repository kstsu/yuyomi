import { useEffect, useRef, useState } from 'react';
import { useLang } from '../../lib/store';
import { EmptyState, LineSkeleton, PageHeader } from '../../components/common';
import { MotionButton, Reveal } from '../../components/motion';
import { ArrowClockwise, BookOpenText, Check, WarningCircle } from '../../components/icons';
import { StoryReader } from './StoryReader';
import { levelLabel, loadStories, rankStories, READY_PCT, type Story } from './stories';
import './reading.css';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; stories: Story[] };

/** The Reading page: the story list, most readable first, and the reader for the story that is open. */
export function ReadingPage() {
  const { lang } = useLang();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  /** The story that was open, so going back puts focus on it in the list. */
  const [lastOpen, setLastOpen] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadStories(lang.id)
      .then((stories) => { if (!cancelled) setLoad({ status: 'ready', stories }); })
      .catch((e: unknown) => { if (!cancelled) setLoad({ status: 'error', message: String((e as Error)?.message ?? e) }); });
    return () => { cancelled = true; };
  }, [lang.id, attempt]);

  const retry = () => { setLoad({ status: 'loading' }); setAttempt((n) => n + 1); };
  const open = (id: string) => { setLastOpen(id); setOpenId(id); };

  const story = load.status === 'ready' ? load.stories.find((s) => s.id === openId) : undefined;
  if (story) return <StoryReader key={story.id} story={story} onBack={() => setOpenId(null)} />;

  return (
    <section>
      <PageHeader title="Reading" sub="Short stories built from the words in your flashcards. Tap any word to see its reading and meaning." />
      {load.status === 'loading' && <LineSkeleton lines={4} label="Loading stories" />}
      {load.status === 'error' && (
        <div className="banner error" role="alert">
          <WarningCircle />
          <span className="banner-body">The stories could not be loaded: {load.message}</span>
          <MotionButton className="btn small" onClick={retry}><ArrowClockwise />Try again</MotionButton>
        </div>
      )}
      {load.status === 'ready' && (load.stories.length === 0
        ? <div className="card"><EmptyState icon={<BookOpenText />} title="No stories yet">There are no stories for {lang.name} in this version of the app.</EmptyState></div>
        : <StoryList stories={load.stories} onOpen={open} focusId={lastOpen} />)}
    </section>
  );
}

function StoryList({ stories, onOpen, focusId }: { stories: Story[]; onOpen: (id: string) => void; focusId: string | null }) {
  const { lang, progress } = useLang();
  const ranked = rankStories(lang.id, stories, progress);
  const anyReady = ranked.some((r) => r.ready.pct >= READY_PCT);
  const focusEl = useRef<HTMLButtonElement>(null);
  // Back from a story: focus returns to the story that was open.
  useEffect(() => { focusEl.current?.focus(); }, []);

  return (
    <>
      <p className="muted story-hint">
        {anyReady
          ? `Stories where you know ${READY_PCT}% of the words or more are marked as a good read. Every story is open to you.`
          : 'Words count as known once you have reviewed their flashcard. Every story is open to you, and the reader shows the meaning of any word.'}
      </p>
      <ol className="story-list">
        {ranked.map(({ story, ready, read }, i) => {
          const level = levelLabel(lang.id, story.level);
          return (
            <li key={story.id}>
              <Reveal transition={{ delay: Math.min(i, 8) * 0.03 }}>
                <MotionButton ref={story.id === focusId ? focusEl : undefined} className="story-item" onClick={() => onOpen(story.id)}>
                  <span className="story-item-title">
                    <span className="jp" lang={lang.id}>{story.title.map((t) => t.t).join('')}</span>
                    <span className="story-item-en">{story.en}</span>
                  </span>
                  <span className="story-item-meta">
                    <span>You know {ready.pct}% of these words</span>
                    <span className="chip">{level.name} ({level.exam})</span>
                    {ready.pct >= READY_PCT && <span className="chip ok">Good read</span>}
                    {read && <span className="chip"><Check />Read</span>}
                  </span>
                </MotionButton>
              </Reveal>
            </li>
          );
        })}
      </ol>
    </>
  );
}
