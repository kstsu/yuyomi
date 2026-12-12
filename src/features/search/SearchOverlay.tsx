import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { MagnifyingGlass, X } from '../../components/icons';
import { LineSkeleton } from '../../components/common';
import { ModalBackdrop, ModalPanel, MotionButton } from '../../components/motion';
import type { LanguageConfig } from '../../languages/types';
import { isFindKey } from '../../lib/findKey';
import { isImeKey } from '../../lib/imeKey';
import { useApp, useLang } from '../../lib/store';
import { buildIndex, queryState, search, type SearchIndex, type SearchItem, type SearchKind } from './searchIndex';

const DEBOUNCE_MS = 90;

/** One index for the language in use, built the first time search opens and replaced when the language changes. */
let cached: { lang: string; index: SearchIndex } | null = null;

function indexFor(lang: LanguageConfig): SearchIndex {
  if (cached?.lang !== lang.id) {
    cached = { lang: lang.id, index: buildIndex({ vocab: lang.vocab, kanji: lang.kanji ?? [], grammar: lang.grammar, romanize: lang.romanize, toNative: lang.toNativeInput }) };
  }
  return cached.index;
}

/** The page that shows each kind of result (kanji live in the language's own module). */
const pageFor = (kind: SearchKind, lang: LanguageConfig): string => (kind === 'vocab' ? 'vocab' : kind === 'grammar' ? 'grammar' : `${lang.id}-kanji`);

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

/**
 * Ctrl+F: one box across vocabulary, kanji and grammar. An editable combobox with a listbox of results (WAI-ARIA
 * authoring practices): focus stays in the box, arrows move the highlighted result, Enter opens it, Escape closes.
 * Drawn above the app but below the title bar, like the poster dialog, so the window controls keep working.
 */
export function SearchOverlay({ onClose }: { onClose: () => void }) {
  const { nav } = useApp();
  const { lang } = useLang();
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState('');
  const debounced = useDebounced(query, DEBOUNCE_MS);
  const [index, setIndex] = useState<SearchIndex | null>(() => (cached?.lang === lang.id ? cached.index : null));
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  // Build the index after the box has painted, so opening never waits for it.
  useEffect(() => {
    if (index) return;
    const t = setTimeout(() => setIndex(indexFor(lang)), 0);
    return () => clearTimeout(t);
  }, [index, lang]);

  const state = queryState(debounced);
  const groups = useMemo(() => (index ? search(index, debounced) : []), [index, debounced]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const waiting = query !== debounced; // typed, but results for it are not ready yet
  const [seen, setSeen] = useState(groups);
  if (seen !== groups) { setSeen(groups); setActive(0); } // new results: the first one is highlighted

  const optionId = (i: number) => `${id}-opt-${i}`;
  const examLabel = (n?: number) => lang.exams.find((e) => e.rank === n)?.label;

  const pick = useCallback((item: SearchItem) => {
    const page = pageFor(item.kind, lang);
    nav(page, item.kind === 'vocab' ? { vocabId: item.id } : item.kind === 'kanji' ? { kanji: item.id } : { lessonId: item.id });
    onClose();
  }, [lang, nav, onClose]);

  // A modal: everything below the title bar is inert, focus starts in the box and stays inside, focus returns on close.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const shell = [...document.querySelectorAll('.window > :not(.titlebar)')];
    shell.forEach((el) => el.setAttribute('inert', ''));
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const composing = isImeKey(e);
      // Ctrl+F again: stay here and select what is typed. Always keep the browser's own find bar away.
      if (isFindKey(e)) { e.preventDefault(); if (!composing) input.current?.select(); return; }
      if (composing) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>('input, button:not(:disabled)')];
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      shell.forEach((el) => el.removeAttribute('inert'));
      if (opener?.isConnected) opener.focus();
    };
  }, [onClose]);

  useEffect(() => { document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [id, active]);

  const onInputKey = (e: ReactKeyboardEvent) => {
    if (isImeKey(e.nativeEvent)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (flat.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length);
    } else if (e.key === 'Enter' && flat[active]) {
      e.preventDefault();
      pick(flat[active]);
    }
  };

  const hasResults = flat.length > 0;
  let n = -1;
  const status = !index ? 'Getting search ready'
    : state !== 'ready' ? ''
    : waiting ? 'Searching'
    : hasResults ? `${flat.length} result${flat.length === 1 ? '' : 's'}` : 'No results';

  return createPortal(
    <ModalBackdrop className="modal-backdrop below-titlebar search-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <ModalPanel ref={dialog} className="modal search-modal" role="dialog" aria-modal="true" aria-label={`Search ${lang.name}`}>
        <div className="search-field">
          <MagnifyingGlass className="search-icon" />
          <input ref={input} className="search-input" type="text" role="combobox" aria-label={`Search ${lang.name} words, kanji and grammar`}
            aria-expanded={hasResults} aria-controls={hasResults ? listId : undefined} aria-autocomplete="list"
            aria-activedescendant={hasResults ? optionId(active) : undefined}
            autoComplete="off" autoCorrect="off" spellCheck={false} placeholder="Search words, kanji and grammar"
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onInputKey} />
          <MotionButton className="icon-btn" onClick={onClose} aria-label="Close search" title="Close (Esc)"><X /></MotionButton>
        </div>
        <p className="sr-only" role="status">{status}</p>
        <div className="search-body">
          {!index && <LineSkeleton lines={3} label="Getting search ready" />}
          {index && state === 'empty' && (
            <p className="search-hint muted">Type an English meaning, romaji or {lang.id === 'ja' ? 'kana' : 'Hangul'}{lang.kanji ? ', or a kanji' : ''}. Enter opens the top result.</p>
          )}
          {index && state === 'short' && <p className="search-hint muted">Keep typing: one letter matches too much.</p>}
          {index && state === 'ready' && !hasResults && !waiting && (
            <div className="search-none">
              <p><strong>Nothing matches &ldquo;{debounced.trim()}&rdquo;</strong></p>
              <p className="muted">Try an English meaning, the reading in romaji, or a shorter part of the word.</p>
            </div>
          )}
          {hasResults && (
            <div id={listId} role="listbox" aria-label="Results" className={waiting ? 'search-results stale' : 'search-results'}>
              {groups.map((g) => (
                <div key={g.kind} role="group" aria-labelledby={`${id}-g-${g.kind}`}>
                  <div id={`${id}-g-${g.kind}`} className="search-group">{g.label}</div>
                  {g.items.map((item) => {
                    const i = ++n;
                    const level = examLabel(item.level);
                    return (
                      <div key={`${item.kind}:${item.id}`} id={optionId(i)} role="option" aria-selected={i === active}
                        className={i === active ? 'search-option active' : 'search-option'}
                        onMouseDown={(e) => e.preventDefault()} onClick={() => pick(item)} onMouseMove={() => { if (active !== i) setActive(i); }}>
                        <span className="search-title jp" lang={lang.id}>{item.title}</span>
                        {item.reading && <span className="search-reading" lang={lang.id}>{item.reading}</span>}
                        <span className="search-detail" lang={item.kind === 'grammar' ? lang.id : undefined}>{item.detail}</span>
                        {level && <span className="chip">{level}</span>}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="search-foot muted small"><kbd>↑</kbd><kbd>↓</kbd> to move, <kbd>Enter</kbd> to open, <kbd>Esc</kbd> to close</p>
      </ModalPanel>
    </ModalBackdrop>,
    document.body,
  );
}
