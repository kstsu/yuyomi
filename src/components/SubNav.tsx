import type { RailSection } from '../lib/nav';
import { SubUnderline } from './motion';

/** The pages of the current section as a quiet row of text links; the active one is underlined in the accent. */
export function SubNav({ section, page, onPick }: { section: RailSection; page: string; onPick: (id: string) => void }) {
  if (section.pages.length < 2) return null;
  return (
    <nav className="subnav" aria-label={`${section.label} pages`}>
      {section.pages.map((p) => {
        const active = p.id === page;
        return (
          <button key={p.id} type="button" className={`subnav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => onPick(p.id)}>
            {p.label}
            {active && <SubUnderline />}
          </button>
        );
      })}
    </nav>
  );
}
