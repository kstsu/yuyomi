import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { CaretDown, Check } from './icons';
import { AnimatePresence, Pop } from './motion';
import type { LanguageMeta } from '../languages';
import type { LangId } from '../lib/types';

/** The language being studied, in the title bar, with a list to switch. */
export function LanguageSwitch({ langId, languages, onLanguage }: { langId: LangId; languages: LanguageMeta[]; onLanguage: (id: LangId) => void }) {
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
  const onMenuKey = (e: KeyboardEvent) => {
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
        aria-label={`Language: ${current.name}. Change language`} onClick={() => setOpen((o) => !o)}>
        {current.name}<CaretDown />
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
