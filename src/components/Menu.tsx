import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { List, X } from './icons';
import { AnimatePresence, MenuItem, MenuPanel } from './motion';
import { listedPages, type MenuSection, type SectionId } from '../lib/nav';
import { useOutsidePress } from '../lib/useOutsidePress';
import type { LangId, MenuLabels } from '../lib/types';

export function Menu({ sections, active, page, langId, labels, onOpen }: {
  sections: MenuSection[];
  active: MenuSection;
  page: string;
  langId: LangId;
  labels: MenuLabels;
  onOpen: (page: string) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<SectionId | null>(null);

  useOutsidePress(wrap, open, () => setOpen(false));

  const toggle = () => {
    setExpanded(listedPages(active).length > 1 ? active.id : null);
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const go = (id: string) => { setOpen(false); onOpen(id); };
  const pick = (s: MenuSection) => {
    const pages = listedPages(s);
    if (pages.length === 1) go(pages[0].id);
    else setExpanded((cur) => (cur === s.id ? null : s.id));
  };

  const keepKeysInMenu = (e: KeyboardEvent) => {
    if (!open || e.key === 'Escape' || e.ctrlKey || e.altKey || e.metaKey) return;
    e.stopPropagation();
    const from = e.target instanceof HTMLElement ? e.target : null;
    const areas = [...(wrap.current?.querySelectorAll<HTMLElement>('.menu-area') ?? [])];
    const pages = [...(wrap.current?.querySelectorAll<HTMLElement>('.menu-page') ?? [])];
    const list = from && pages.includes(from) ? pages : areas;
    const i = from ? list.indexOf(from) : -1;
    let to: HTMLElement | undefined;
    if (e.key === 'ArrowDown') to = list[(i + 1) % list.length];
    else if (e.key === 'ArrowUp') to = list[(Math.max(i, 0) - 1 + list.length) % list.length];
    else if (e.key === 'ArrowRight' && list === areas) to = pages[0];
    else if (e.key === 'ArrowLeft' && list === pages) to = areas.find((a) => a.getAttribute('aria-expanded') === 'true');
    if (!to) return;
    e.preventDefault();
    to.focus();
  };

  return (
    <div className="menu" ref={wrap} onKeyDown={keepKeysInMenu}
      onBlur={(e) => { if (e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" className="bar-btn" aria-expanded={open} aria-controls="menu" onClick={toggle}>
        {open ? <X /> : <List />}{open ? 'Close' : 'Menu'}
      </button>
      <AnimatePresence>
        {open && (
          <MenuPanel id="menu" aria-label="Menu" className={`menu-panel ${labels}${expanded ? ' expanded' : ''}`}>
            <ul className="menu-areas">
              {sections.map((s, i) => {
                const pages = listedPages(s);
                const single = pages.length === 1;
                const glyph = labels === 'characters' ? s.glyph[langId] : undefined;
                const isExpanded = expanded === s.id;
                return (
                  <MenuItem key={s.id} index={i} className={s.id === 'more' ? 'menu-more' : undefined}>
                    <button type="button" className={`menu-area${s.id === active.id ? ' here' : ''}`} aria-label={s.label}
                      aria-current={s.id === active.id ? (single && pages[0].id === page ? 'page' : 'true') : undefined}
                      aria-expanded={single ? undefined : isExpanded} onClick={() => pick(s)}>
                      {glyph ? <span className="menu-glyph" lang={langId}>{glyph}</span> : s.label}
                    </button>
                    {glyph && <span className="menu-name" aria-hidden="true">{s.label}<small>{s.reading?.[langId]}</small></span>}
                    {isExpanded && (
                      <ul className="menu-pages" aria-label={`${s.label} pages`}>
                        {pages.map((p, n) => (
                          <MenuItem key={p.id} index={n}>
                            <button type="button" className={`menu-page${p.id === page ? ' here' : ''}`}
                              aria-current={p.id === page ? 'page' : undefined} onClick={() => go(p.id)}>{p.label}</button>
                          </MenuItem>
                        ))}
                      </ul>
                    )}
                  </MenuItem>
                );
              })}
            </ul>
          </MenuPanel>
        )}
      </AnimatePresence>
    </div>
  );
}
