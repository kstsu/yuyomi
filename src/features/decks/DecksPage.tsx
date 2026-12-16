import { useCallback, useRef, useState } from 'react';
import { useApp, useLang, updateLangProgress } from '../../lib/store';
import { useDeckFile } from '../../lib/useDecks';
import { saveDecks, startOverDecks } from '../../lib/deckStore';
import {
  addCard, applyDeckChange, createDeck, deleteCards, deleteDeck, emptyContent, forgetAllDecks, importCards, renameDeck, serializeContent,
  setDeckEnabled, updateCard, type CardInput, type DeckChange, type DeckContent,
} from '../../lib/customDecks';
import type { ImportPreview } from '../../lib/deckImport';
import type { CustomDeck } from '../../lib/types';
import { ArrowClockwise, Cards, CheckCircle, Plus, UploadSimple, WarningCircle } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton, RevealText, Skel } from '../../components/motion';
import { DeckView, type DeckViewActions } from './DeckView';
import { ImportPanel, type ImportTarget } from './ImportPanel';
import { ConfirmDelete } from './ConfirmDelete';
import { canPickWithDialog, pickWithDialog, readTextFile, type PickResult } from './pickFile';
import './decks.css';

type Message = { kind: 'ok' | 'error'; text: string };
const plural = (x: number, one: string) => `${x.toLocaleString('en-US')} ${x === 1 ? one : `${one}s`}`;

/**
 * Study > Decks: the learner's own decks next to the built-in lists (which stay read-only). Make a deck, write
 * cards, import a CSV/TSV or an Anki package, turn decks on or off for Flashcards, rename and delete.
 * The deck file is loaded only while this page (or studying with own decks) needs it.
 */
export function DecksPage() {
  const { state, update, nav } = useApp();
  const { lang, progress } = useLang();
  const file = useDeckFile(true);
  const decks = progress.decks ?? [];
  const content = file.status === 'ready' ? file.content ?? emptyContent() : null;

  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [reading, setReading] = useState(false);
  const [confirmStartOver, setConfirmStartOver] = useState(false);
  const [confirmForget, setConfirmForget] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  /** Writes the deck file, then (once it is on disk) the deck list and schedules in progress. */
  const commit = useCallback(async (change: DeckChange): Promise<boolean> => {
    setBusy(true);
    try {
      await saveDecks(lang.id, change.content, serializeContent(change.content, change.decks));
      update((s) => updateLangProgress(s, lang.id, (p) => applyDeckChange(p, change)));
      return true;
    } catch (e) {
      setMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Your decks could not be saved.' });
      return false;
    } finally {
      setBusy(false);
    }
  }, [lang.id, update]);

  /** Changes that only touch the deck list (on/off, name) need no deck file write. */
  const setList = useCallback((next: CustomDeck[]) => update((s) => updateLangProgress(s, lang.id, (p) => applyDeckChange(p, { decks: next }))), [lang.id, update]);

  const onPicked = (r: PickResult) => {
    if (!r) return;
    if (r.ok) { setPreview(r.preview); setMsg(null); } else setMsg({ kind: 'error', text: r.message });
  };
  const importFile = async () => {
    if (!canPickWithDialog()) { fileInput.current?.click(); return; }
    setReading(true);
    setMsg(null);
    try { onPicked(await pickWithDialog()); } finally { setReading(false); }
  };

  const runImport = async (target: ImportTarget) => {
    if (!content || !preview) return;
    let base: { content: DeckContent; decks: CustomDeck[] } = { content, decks };
    let deckId: string;
    let deckName: string;
    if (target.kind === 'new') {
      const made = createDeck(content, decks, target.name);
      if (!made.ok) { setMsg({ kind: 'error', text: made.message }); return; }
      base = made.change;
      deckId = made.deck.id;
      deckName = made.deck.name;
    } else {
      deckId = target.deckId;
      deckName = decks.find((d) => d.id === deckId)?.name ?? 'the deck';
    }
    const r = importCards(base.content, base.decks, deckId, preview.cards);
    if (!r.ok) { setMsg({ kind: 'error', text: r.message }); return; }
    if (!(await commit(r.change))) return;
    const { added, duplicates, overLimit } = r.summary;
    const extra = [
      duplicates ? `${plural(duplicates, 'card')} ${duplicates === 1 ? 'was' : 'were'} already in the deck.` : '',
      overLimit ? `${plural(overLimit, 'card')} did not fit under the limit.` : '',
    ].filter(Boolean).join(' ');
    setPreview(null);
    setMsg({ kind: 'ok', text: `Added ${plural(added, 'card')} to ${deckName}. They start as new cards in Flashcards.${extra ? ` ${extra}` : ''}` });
    setOpen(deckId);
  };

  const newDeck = async () => {
    if (!content) return;
    const base = 'New deck';
    let name = base;
    for (let i = 2; decks.some((d) => d.name.toLocaleLowerCase() === name.toLocaleLowerCase()); i++) name = `${base} ${i}`;
    const made = createDeck(content, decks, name);
    if (!made.ok) { setMsg({ kind: 'error', text: made.message }); return; }
    if (await commit(made.change)) { setMsg(null); setOpen(made.deck.id); }
  };

  const hiddenInput = (
    <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" hidden
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void readTextFile(f).then(onPicked); }} />
  );

  const feedback = msg && (msg.kind === 'error'
    ? <p className="field-error deck-message" role="alert"><WarningCircle />{msg.text}</p>
    : <RevealText className="feedback ok deck-message" role="status"><CheckCircle />{msg.text}</RevealText>);

  const importStep = preview && content && (
    <ImportPanel preview={preview} decks={decks} content={content} busy={busy}
      onCancel={() => setPreview(null)} onImport={(t) => void runImport(t)} />
  );

  const openDeck = open ? decks.find((d) => d.id === open) : undefined;
  if (openDeck && content) {
    const actions: DeckViewActions = {
      addCard: async (input: CardInput) => {
        const r = addCard(content, decks, openDeck.id, input);
        if (!r.ok) { setMsg({ kind: 'error', text: r.message }); return false; }
        const ok = await commit(r.change);
        if (ok) setMsg({ kind: 'ok', text: `Card added: ${r.card.front}` });
        return ok;
      },
      updateCard: async (cardId, input) => {
        const r = updateCard(content, decks, openDeck.id, cardId, input);
        if (!r.ok) { setMsg({ kind: 'error', text: r.message }); return false; }
        const ok = await commit(r.change);
        if (ok) setMsg({ kind: 'ok', text: 'Card saved.' });
        return ok;
      },
      deleteCard: async (cardId) => {
        const ok = await commit(deleteCards(content, decks, openDeck.id, [cardId]));
        if (ok) setMsg({ kind: 'ok', text: 'Card deleted.' });
        return ok;
      },
      rename: async (name) => {
        const r = renameDeck(content, decks, openDeck.id, name);
        if (!r.ok) return r.message;
        setList(r.change.decks);
        setMsg({ kind: 'ok', text: 'Deck renamed.' });
        return null;
      },
      setEnabled: (enabled) => setList(setDeckEnabled(decks, openDeck.id, enabled)),
      deleteDeck: async () => {
        const ok = await commit(deleteDeck(content, decks, openDeck.id));
        if (ok) { setOpen(null); setMsg({ kind: 'ok', text: `Deleted ${openDeck.name}.` }); }
        return ok;
      },
      importFile: () => void importFile(),
    };
    return (
      <>
        {hiddenInput}
        <DeckView key={openDeck.id} deck={openDeck} cards={content.decks[openDeck.id] ?? []} langId={lang.id} busy={busy} actions={actions}
          onBack={() => { setOpen(null); setMsg(null); }} notice={<>{feedback}{importStep}</>} />
      </>
    );
  }

  return (
    <section className="decks-page">
      {hiddenInput}
      <PageHeader title="Decks"
        sub="Make your own flashcards, or bring them from Anki or a spreadsheet. Decks that are on join your flashcard sessions, with the same reviews as the built-in cards."
        actions={content && (
          <>
            <MotionButton className="btn primary" disabled={busy} onClick={() => void newDeck()}><Plus />New deck</MotionButton>
            <MotionButton className="btn" disabled={reading} onClick={() => void importFile()}><UploadSimple />{reading ? 'Reading the file...' : 'Import file'}</MotionButton>
          </>
        )} />
      {feedback}
      {importStep}

      <div className="section">
        <h2>Your decks</h2>
        {file.status === 'error' ? (
          <div className="banner error" role="alert">
            <WarningCircle />
            <span className="banner-body">{file.error} Your cards and progress were not changed.</span>
            <MotionButton className="btn small" onClick={file.retry}><ArrowClockwise />Try again</MotionButton>
            {file.missing
              ? <MotionButton className="btn small ghost" onClick={() => setConfirmForget(true)}>Forget my own decks</MotionButton>
              : <MotionButton className="btn small ghost" onClick={() => setConfirmStartOver(true)}>Start over</MotionButton>}
          </div>
        ) : !content ? (
          <DeckListSkeleton />
        ) : decks.length === 0 ? (
          <EmptyState icon={<Cards />} title="No decks of your own yet"
            actions={<>
              <MotionButton className="btn primary" disabled={busy} onClick={() => void newDeck()}><Plus />New deck</MotionButton>
              <MotionButton className="btn" onClick={() => void importFile()}><UploadSimple />Import file</MotionButton>
            </>}>
            Write cards for words from your textbook or class, or import a deck from Anki (.apkg) or a CSV or TSV file.
          </EmptyState>
        ) : (
          <ul className="deck-list" aria-label="Your decks">
            {decks.map((d) => (
              <li key={d.id} className="deck-row">
                <MotionButton kind="btn" className="deck-open" onClick={() => { setOpen(d.id); setMsg(null); }} aria-label={`Open ${d.name}`}>
                  <span className="deck-name">{d.name}</span>
                  <span className="muted small">{plural(content.decks[d.id]?.length ?? 0, 'card')}</span>
                </MotionButton>
                <label className="check deck-toggle">
                  <input type="checkbox" checked={d.enabled} disabled={busy} onChange={(e) => setList(setDeckEnabled(decks, d.id, e.target.checked))} aria-label={`Study ${d.name} in Flashcards`} />
                  Study
                </label>
              </li>
            ))}
          </ul>
        )}
        <AnimatePresence initial={false}>
          {confirmStartOver && (
            <ConfirmDelete key="start-over" label="Confirm starting over" confirmLabel="Start over" busy={busy}
              onCancel={() => setConfirmStartOver(false)}
              onConfirm={() => {
                setBusy(true);
                startOverDecks(lang.id)
                  .then(() => { setConfirmStartOver(false); setMsg({ kind: 'ok', text: 'The unreadable file was kept under another name. Your study progress is kept.' }); })
                  .catch((e) => setMsg({ kind: 'error', text: `Could not start over: ${e instanceof Error ? e.message : String(e)}` }))
                  .finally(() => setBusy(false));
              }}>
              Start over? The file that cannot be read is kept in the app's folder under another name. Your study progress for your own cards is kept too, but the cards will not show here until a readable file is back.
            </ConfirmDelete>
          )}
          {confirmForget && (
            <ConfirmDelete key="forget" label="Confirm forgetting your own decks" confirmLabel="Forget my own decks" busy={false}
              onCancel={() => setConfirmForget(false)}
              onConfirm={() => {
                update((s) => updateLangProgress(s, lang.id, forgetAllDecks));
                setConfirmForget(false);
                setMsg({ kind: 'ok', text: 'Your own decks were forgotten.' });
              }}>
              Forget your own decks? The deck list and your study progress for your own cards are removed. This cannot be undone.
            </ConfirmDelete>
          )}
        </AnimatePresence>
      </div>

      <div className="section">
        <h2>Built in</h2>
        <p className="section-desc">These lists come with kotoba for your level. They cannot be changed, but you can add their words to Flashcards from Vocabulary.</p>
        <ul className="deck-list" aria-label="Built-in decks">
          {lang.decks.map((d) => (
            <li key={d.id} className="deck-row builtin">
              <span className="deck-open static">
                <span className="deck-name">{d.label}</span>
                <span className="muted small">{plural(d.cardIds(state.settings.level).length, 'card')} at your level</span>
              </span>
              <span className="chip">Built in</span>
            </li>
          ))}
        </ul>
        <div className="row"><MotionButton className="btn ghost" onClick={() => nav('vocab')}>Browse Vocabulary</MotionButton></div>
      </div>
    </section>
  );
}

/** Shaped like the deck list: a few rows with a name and a count. */
function DeckListSkeleton() {
  return (
    <div className="deck-list" role="status" aria-label="Loading your decks">
      {[0, 1, 2].map((i) => (
        <div key={i} className="deck-row">
          <span className="deck-open static"><Skel className="line deck-skel-name" style={{ width: `${12 - i * 2}rem` }} /><Skel className="line deck-skel-count" /></span>
        </div>
      ))}
    </div>
  );
}
