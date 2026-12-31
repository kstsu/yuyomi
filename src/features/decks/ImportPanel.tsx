import { useEffect, useId, useRef, useState } from 'react';
import type { CustomDeck } from '../../lib/types';
import { DECK_LIMITS, cleanName, nameProblem, totals, type DeckContent } from '../../lib/customDecks';
import { deckNameFromFile, type ImportPreview } from '../../lib/deckImport';
import { isImeKey } from '../../lib/imeKey';
import { Info, UploadSimple, WarningCircle } from '../../components/icons';
import { MotionButton, Reveal } from '../../components/motion';
import { Select } from '../../components/Select';

export type ImportTarget = { kind: 'new'; name: string } | { kind: 'existing'; deckId: string };

const PREVIEW_ROWS = 5;
const NEW = '__new__';
const n = (x: number) => x.toLocaleString('en-US');
const plural = (x: number, one: string, many = `${one}s`) => `${n(x)} ${x === 1 ? one : many}`;

/** What happened to the file, in plain sentences (only the ones that apply). */
function facts(p: ImportPreview): string[] {
  const out: string[] = [];
  if (p.skipped) out.push(`${plural(p.skipped, p.kind === 'anki' ? 'note' : 'row')} without a front or a back ${p.skipped === 1 ? 'was' : 'were'} left out.`);
  if (p.shortened) out.push(`${plural(p.shortened, 'card')} ${p.shortened === 1 ? 'was' : 'were'} cut to fit the length limit.`);
  if (p.truncated) out.push(`Only the first ${n(DECK_LIMITS.cards)} cards were read.`);
  if (p.kind === 'anki' && p.hasMedia) out.push('Pictures and sound are not imported, only the text.');
  if (p.kind === 'anki') out.push('Each note becomes one card: its first field is the front and its second field the back.');
  out.push('All cards start as new cards, even if you studied them before.');
  return out;
}

/**
 * The step between reading a file and adding its cards: what was found, the first few cards, and which deck they
 * go into. Nothing is saved until the learner presses Import.
 */
export function ImportPanel({ preview, decks, content, busy, onImport, onCancel }: {
  preview: ImportPreview;
  decks: readonly CustomDeck[];
  content: DeckContent;
  busy: boolean;
  onImport: (target: ImportTarget) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const canMakeDeck = decks.length < DECK_LIMITS.decks;
  const [target, setTarget] = useState<string>(canMakeDeck || !decks.length ? NEW : decks[0].id);
  const [name, setName] = useState(() => deckNameFromFile(preview.name));
  const [nameError, setNameError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const count = preview.cards.length;
  const room = Math.max(0, DECK_LIMITS.cards - totals(content, decks).cards);
  const hasReading = preview.cards.slice(0, PREVIEW_ROWS).some((c) => c.reading);

  const submit = () => {
    if (target !== NEW) { onImport({ kind: 'existing', deckId: target }); return; }
    const problem = canMakeDeck ? nameProblem(cleanName(name), decks) : `You have ${DECK_LIMITS.decks} decks, the most yuyomi keeps. Pick one of them.`;
    setNameError(problem);
    if (problem) { document.getElementById(`${id}-name`)?.focus(); return; }
    onImport({ kind: 'new', name });
  };

  if (!count) {
    return (
      <Reveal className="deck-panel" role="region" aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>No cards found in {preview.name}</h2>
        <p className="muted">Each line needs a front and a back, separated by a tab, a comma or a semicolon.{preview.skipped ? ` ${plural(preview.skipped, 'line')} had only one of them.` : ''}</p>
        <div className="row"><MotionButton className="btn" onClick={onCancel}>Close</MotionButton></div>
      </Reveal>
    );
  }

  return (
    <Reveal className="deck-panel" role="region" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1}>Import {plural(count, 'card')} from {preview.name}</h2>
      <ul className="deck-facts">
        {facts(preview).map((f) => <li key={f}>{f}</li>)}
      </ul>

      <div className="deck-table-wrap">
        <table className="vocab-table deck-table">
          <caption className="muted small">{count > PREVIEW_ROWS ? `The first ${PREVIEW_ROWS} of ${n(count)} cards` : 'The cards'}</caption>
          <thead><tr><th scope="col">Front</th><th scope="col">Back</th>{hasReading && <th scope="col">Reading</th>}</tr></thead>
          <tbody>
            {preview.cards.slice(0, PREVIEW_ROWS).map((c, i) => (
              <tr key={i}><td className="deck-cell">{c.front}</td><td className="deck-cell">{c.back}</td>{hasReading && <td className="deck-cell">{c.reading ?? ''}</td>}</tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="deck-form-grid">
        <div className="field">
          <span className="field-label" id={`${id}-target`}>Add the cards to</span>
          <Select value={target} onChange={(v) => { setTarget(v); setNameError(null); }} aria-labelledby={`${id}-target`} options={[
            { value: NEW, label: 'A new deck', disabled: !canMakeDeck },
            ...decks.map((d) => ({ value: d.id, label: d.name })),
          ]} />
        </div>
        {target === NEW && (
          <div className="field">
            <label className="field-label" htmlFor={`${id}-name`}>Name of the new deck</label>
            <input id={`${id}-name`} type="text" className="input" value={name} maxLength={DECK_LIMITS.name} autoComplete="off"
              aria-invalid={!!nameError} aria-describedby={nameError ? `${id}-name-err` : undefined}
              onChange={(e) => { setName(e.target.value); setNameError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !isImeKey(e.nativeEvent)) { e.preventDefault(); submit(); } }} />
            {nameError && <p id={`${id}-name-err`} className="field-error" role="alert"><WarningCircle />{nameError}</p>}
          </div>
        )}
      </div>

      {count > room && (
        <p className="field-warn" role="status"><Info />
          {room === 0
            ? `Your decks already hold ${n(DECK_LIMITS.cards)} cards, the most yuyomi keeps for one language. Delete some cards first.`
            : `Only ${plural(room, 'more card')} fit: yuyomi keeps up to ${n(DECK_LIMITS.cards)} cards for one language. The rest will be left out.`}
        </p>
      )}

      <div className="row deck-panel-actions">
        <MotionButton className="btn primary" disabled={busy || room === 0} onClick={submit}><UploadSimple />{busy ? 'Importing...' : `Import ${plural(Math.min(count, room), 'card')}`}</MotionButton>
        <MotionButton className="btn ghost" onClick={onCancel}>Cancel</MotionButton>
      </div>
    </Reveal>
  );
}
