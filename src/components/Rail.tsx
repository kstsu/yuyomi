import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { m } from 'motion/react';
import { Check, GearSix, Info, MagnifyingGlass, Question, type Icon } from './icons';
import { AnimatePresence, Pop, RailSeal, SideTip } from './motion';
import { MAIN_SECTIONS, type RailSection, type SectionId } from '../lib/nav';
import type { LanguageMeta } from '../languages';
import type { LangId } from '../lib/types';

const FOOT_ICONS: Partial<Record<SectionId, Icon>> = { settings: GearSix, help: Question, about: Info };

/** The search button is not a page, but its label is drawn like the sections'. */
const SEARCH_TIP: RailSection = { id: 'help', label: 'Search', hint: 'Find words, kanji and grammar', pages: [], glyph: {} };

interface Tip { label: string; hint: string; keys?: string; reading?: string; top: number }

/**
 * The vertical character rail on the right edge of the window. One large character per section, read top to
 * bottom; hovering or focusing one shows its name beside it. The active section wears a seal-red frame.
 * Keyboard: Tab or the arrow keys move between sections, Enter opens one, Ctrl+1 to Ctrl+7 jump directly.
 */
export function Rail({ sections, active, langId, languages, onPick, onLanguage, onSearch }: {
  sections: RailSection[];
  active: SectionId;
  langId: LangId;
  languages: LanguageMeta[];
  onPick: (s: RailSection) => void;
  onLanguage: (id: LangId) => void;
  onSearch: () => void;
}) {
  const navRef = useRef<HTMLElement>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const main = sections.filter((s) => MAIN_SECTIONS.includes(s.id));
  const foot = sections.filter((s) => !MAIN_SECTIONS.includes(s.id));

  const show = (el: HTMLElement, s: RailSection, keys?: string) => {
    const nav = navRef.current;
    if (!nav) return;
    const r = el.getBoundingClientRect(), n = nav.getBoundingClientRect();
    setTip({ label: s.label, hint: s.hint, keys, reading: s.reading?.[langId], top: r.top - n.top + r.height / 2 });
  };
  const hide = () => setTip(null);
  /** Keyboard focus shows the label; a mouse click (which also focuses) does not leave it hanging. */
  const showOnFocus = (el: HTMLElement, s: RailSection, keys?: string) => { if (el.matches(':focus-visible')) show(el, s, keys); };

  /** Up and down arrows move focus through the rail's buttons, wrapping around. */
  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...(navRef.current?.querySelectorAll<HTMLButtonElement>('button[data-rail]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  };

  return (
    <nav id="rail" className="rail" aria-label="Sections" ref={navRef} onKeyDown={onKeyDown} onMouseLeave={hide}>
      <LanguageSwitch langId={langId} languages={languages} onLanguage={onLanguage} />
      <ul className="rail-main">
        {main.map((s, i) => {
          const isActive = s.id === active;
          const keys = `Ctrl+${i + 1}`;
          return (
            <li key={s.id}>
              <m.button type="button" data-rail className={`rail-item ${isActive ? 'active' : ''}`} aria-label={s.label}
                aria-current={isActive ? 'page' : undefined} aria-keyshortcuts={`Control+${i + 1}`}
                whileTap={{ scale: 0.94 }}
                onClick={() => { onPick(s); hide(); }}
                onMouseEnter={(e) => show(e.currentTarget, s, keys)} onFocus={(e) => showOnFocus(e.currentTarget, s, keys)} onBlur={hide}>
                {isActive && <RailSeal />}
                <span className="rail-glyph" lang={langId} aria-hidden="true">{s.glyph[langId] ?? s.label.slice(0, 1)}</span>
              </m.button>
            </li>
          );
        })}
      </ul>
      <ul className="rail-foot">
        <li>
          <m.button type="button" data-rail className="rail-foot-item" aria-label="Search" aria-keyshortcuts="Control+F" whileTap={{ scale: 0.92 }}
            onClick={() => { onSearch(); hide(); }}
            onMouseEnter={(e) => show(e.currentTarget, SEARCH_TIP, 'Ctrl+F')} onFocus={(e) => showOnFocus(e.currentTarget, SEARCH_TIP, 'Ctrl+F')} onBlur={hide}>
            <MagnifyingGlass />
          </m.button>
        </li>
        {foot.map((s) => {
          const FootIcon = FOOT_ICONS[s.id] ?? Info;
          const isActive = s.id === active;
          return (
            <li key={s.id}>
              <m.button type="button" data-rail className={`rail-foot-item ${isActive ? 'active' : ''}`} aria-label={s.label}
                aria-current={isActive ? 'page' : undefined} whileTap={{ scale: 0.92 }}
                onClick={() => onPick(s)}
                onMouseEnter={(e) => show(e.currentTarget, s)} onFocus={(e) => showOnFocus(e.currentTarget, s)} onBlur={hide}>
                <FootIcon />
              </m.button>
            </li>
          );
        })}
      </ul>
      <AnimatePresence>
        {tip && (
          <SideTip key={tip.label} top={tip.top}>
            <span className="rail-tip-label">{tip.label}{tip.keys && <kbd>{tip.keys}</kbd>}</span>
            {tip.reading && <span className="rail-tip-reading">{tip.reading}</span>}
            <span className="rail-tip-hint">{tip.hint}</span>
          </SideTip>
        )}
      </AnimatePresence>
    </nav>
  );
}

/** Small control at the top of the rail: the current language, with a menu to switch. */
function LanguageSwitch({ langId, languages, onLanguage }: { langId: LangId; languages: LanguageMeta[]; onLanguage: (id: LangId) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const current = languages.find((l) => l.id === langId) ?? languages[0];

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [open]);

  const close = (refocus = true) => { setOpen(false); if (refocus) btn.current?.focus(); };
  const onMenuKey = (e: ReactKeyboardEvent) => {
    const items = [...(wrap.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]:not(:disabled)') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation();
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };

  return (
    <div className="lang-switch" ref={wrap}>
      <button ref={btn} type="button" className="lang-btn" aria-haspopup="menu" aria-expanded={open}
        aria-label={`Language: ${current.name}. Change language`} title="Change language" onClick={() => setOpen((o) => !o)}>
        <span lang={current.id}>{current.nativeName.slice(0, 1)}</span>
      </button>
      <AnimatePresence>
        {open && (
          <Pop className="lang-menu" role="menu" aria-label="Language" onKeyDown={onMenuKey}>
            {languages.map((l) => (
              <button key={l.id} type="button" role="menuitemradio" aria-checked={l.id === langId} disabled={!l.available}
                className="lang-option" onClick={() => { onLanguage(l.id); close(); }}>
                <span lang={l.id} className="lang-native">{l.nativeName}</span>
                <span className="lang-name">{l.name}{l.available ? '' : ' (coming soon)'}</span>
                <span className="lang-check" aria-hidden="true">{l.id === langId && <Check />}</span>
              </button>
            ))}
          </Pop>
        )}
      </AnimatePresence>
    </div>
  );
}
