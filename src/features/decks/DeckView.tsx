import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CustomDeck } from '../../lib/types';
import { DECK_LIMITS, type CardInput, type CustomCard } from '../../lib/customDecks';
import { isImeKey } from '../../lib/imeKey';
import { ArrowLeft, Cards, MagnifyingGlass, PencilSimpleLine, Plus, Trash, UploadSimple, WarningCircle } from '../../components/icons';
import { EmptyState, PageHeader } from '../../components/common';
import { AnimatePresence, MotionButton, Reveal } from '../../components/motion';
import { CardForm } from './CardForm';
import { ConfirmDelete } from './ConfirmDelete';

/** Cards shown at once; more on request, so a 10,000-card deck stays light. */
const PAGE = 50;

const matches = (c: CustomCard, q: string) => [c.front, c.back, c.reading ?? '', c.notes ?? ''].some((f) => f.toLocaleLowerCase().includes(q));
const plural = (x: number, one: string) => `${x.toLocaleString('en-US')} ${x === 1 ? one : `${one}s`}`;

export interface DeckViewActions {
  addCard: (input: CardInput) => Promise<boolean>;
  updateCard: (cardId: string, input: CardInput) => Promise<boolean>;
  deleteCard: (cardId: string) => Promise<boolean>;
  rename: (name: string) => Promise<string | null>;
  setEnabled: (enabled: boolean) => void;
  deleteDeck: () => Promise<boolean>;
  importFile: () => void;
}

/** One deck: its cards, a form to add and edit them, and the deck's settings. */
export function DeckView({ deck, cards, langId, busy, actions, onBack, notice }: {
  deck: CustomDeck;
  cards: CustomCard[];
  langId: string;
  busy: boolean;
  actions: DeckViewActions;
  onBack: () => void;
  /** Page messages and the import step, shown under the deck's settings. */
  notice?: ReactNode;
}) {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [confirmDeck, setConfirmDeck] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => { back.current?.focus(); }, []);

  const q = useDeferredValue(query.trim().toLocaleLowerCase());
  const found = useMemo(() => (q ? cards.filter((c) => matches(c, q)) : cards), [cards, q]);
  const visible = found.slice(0, shown);
  const focusLater = (elementId: string) => requestAnimationFrame(() => document.getElementById(elementId)?.focus());

  return (
    <section className="deck-view">
      <MotionButton ref={back} className="btn small ghost back-link" onClick={onBack}><ArrowLeft />All decks</MotionButton>
      <PageHeader title={deck.name}
        sub={`${plural(cards.length, 'card')}. ${deck.enabled ? 'Studied in Flashcards.' : 'Turned off, so Flashcards leaves it out.'}`}
        actions={(
          <>
            <MotionButton id={`${id}-add`} className="btn primary" disabled={adding} onClick={() => { setAdding(true); setEditing(null); }}><Plus />Add card</MotionButton>
            <MotionButton className="btn" onClick={actions.importFile}><UploadSimple />Import file</MotionButton>
          </>
        )} />

      <div className="deck-settings">
        <label className="check">
          <input type="checkbox" checked={deck.enabled} disabled={busy} onChange={(e) => actions.setEnabled(e.target.checked)} />
          Study this deck in Flashcards
        </label>
        <MotionButton className="btn small ghost" onClick={() => setRenaming(true)} disabled={renaming}><PencilSimpleLine />Rename</MotionButton>
        <MotionButton className="btn small ghost" onClick={() => setConfirmDeck(true)}><Trash />Delete deck</MotionButton>
      </div>

      {notice}

      <AnimatePresence initial={false}>
        {renaming && <RenameForm key="rename" name={deck.name} busy={busy} onRename={actions.rename} onDone={() => setRenaming(false)} />}
        {confirmDeck && (
          <ConfirmDelete key="confirm" label="Confirm deleting the deck" confirmLabel="Delete deck" busy={busy}
            onCancel={() => setConfirmDeck(false)} onConfirm={() => void actions.deleteDeck()}>
            Delete <b>{deck.name}</b> and its {plural(cards.length, 'card')}? What you learned with them is removed too. This cannot be undone.
          </ConfirmDelete>
        )}
      </AnimatePresence>

      {adding && (
        <Reveal className="deck-panel">
          <CardForm title="New card" saveLabel="Add card" busy={busy}
            onSave={actions.addCard} onCancel={() => { setAdding(false); focusLater(`${id}-add`); }} />
          {cards.length >= DECK_LIMITS.cards && <p className="field-warn"><WarningCircle />This deck is full.</p>}
        </Reveal>
      )}

      {cards.length === 0 ? (
        !adding && (
          <EmptyState icon={<Cards />} title="This deck has no cards yet"
            actions={<>
              <MotionButton className="btn primary" onClick={() => setAdding(true)}><Plus />Add card</MotionButton>
              <MotionButton className="btn" onClick={actions.importFile}><UploadSimple />Import file</MotionButton>
            </>}>
            Write cards one by one, or import a CSV, a TSV or an Anki deck.
          </EmptyState>
        )
      ) : (
        <>
          {cards.length > 10 && (
            <div className="field deck-search">
              <label className="field-label" htmlFor={`${id}-search`}>Search this deck</label>
              <div className="deck-search-box">
                <MagnifyingGlass />
                <input id={`${id}-search`} type="search" className="input" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} />
              </div>
            </div>
          )}
          <p className="muted small" role="status">{q ? `${plural(found.length, 'card')} found` : ''}</p>
          <ul className="deck-cards" aria-label={`Cards in ${deck.name}`}>
            {visible.map((c) => (
              <li key={c.id} className="deck-card">
                {editing === c.id ? (
                  <CardForm title="Edit card" saveLabel="Save card" busy={busy} initial={c}
                    onSave={async (input) => { const ok = await actions.updateCard(c.id, input); if (ok) { setEditing(null); focusLater(`${id}-${c.id}-edit`); } return ok; }}
                    onCancel={() => { setEditing(null); focusLater(`${id}-${c.id}-edit`); }} />
                ) : (
                  <>
                    <div className="deck-card-text">
                      <span className="deck-card-front jp" lang={langId}>{c.front}</span>
                      {c.reading && <span className="muted small jp" lang={langId}>{c.reading}</span>}
                      <span className="deck-card-back">{c.back}</span>
                      {c.notes && <span className="muted small deck-card-notes">{c.notes}</span>}
                    </div>
                    <span className="deck-card-actions">
                      <MotionButton id={`${id}-${c.id}-edit`} className="icon-btn" title="Edit" aria-label={`Edit card: ${c.front}`} onClick={() => { setEditing(c.id); setAdding(false); setDeleting(null); }}><PencilSimpleLine /></MotionButton>
                      <MotionButton className="icon-btn" title="Delete" aria-label={`Delete card: ${c.front}`} onClick={() => setDeleting(c.id)}><Trash /></MotionButton>
                    </span>
                    {deleting === c.id && (
                      <ConfirmDelete label="Confirm deleting the card" confirmLabel="Delete card" busy={busy}
                        onCancel={() => { setDeleting(null); focusLater(`${id}-${c.id}-edit`); }}
                        onConfirm={() => void actions.deleteCard(c.id).then((ok) => { if (ok) { setDeleting(null); focusLater(`${id}-add`); } })}>
                        Delete <b>{c.front}</b>? What you learned with it is removed too.
                      </ConfirmDelete>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {q && !found.length && <p className="muted">No card in this deck has "{query.trim()}".</p>}
          {found.length > shown && (
            <MotionButton className="btn" onClick={() => setShown((s) => s + PAGE)}>Show {Math.min(PAGE, found.length - shown)} more of {found.length.toLocaleString('en-US')}</MotionButton>
          )}
        </>
      )}
    </section>
  );
}

function RenameForm({ name, busy, onRename, onDone }: { name: string; busy: boolean; onRename: (name: string) => Promise<string | null>; onDone: () => void }) {
  const id = useId();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.select(); }, []);
  const save = async () => {
    const problem = await onRename(value);
    if (problem) { setError(problem); input.current?.focus(); } else onDone();
  };
  return (
    <Reveal className="deck-panel">
      <form className="deck-rename" onSubmit={(e) => { e.preventDefault(); void save(); }} onKeyDown={(e) => { if (e.key === 'Escape' && !isImeKey(e.nativeEvent)) { e.preventDefault(); onDone(); } }}>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-name`}>Deck name</label>
          <input ref={input} id={`${id}-name`} type="text" className="input" value={value} maxLength={DECK_LIMITS.name} autoComplete="off"
            aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} onChange={(e) => { setValue(e.target.value); setError(null); }} />
          {error && <p id={`${id}-err`} className="field-error" role="alert"><WarningCircle />{error}</p>}
        </div>
        <div className="row">
          <MotionButton type="submit" className="btn primary" disabled={busy}>Save name</MotionButton>
          <MotionButton type="button" className="btn ghost" onClick={onDone}>Cancel</MotionButton>
        </div>
      </form>
    </Reveal>
  );
}
