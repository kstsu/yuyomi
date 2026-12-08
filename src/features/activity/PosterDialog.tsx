import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp, useLang } from '../../lib/store';
import { isTauri } from '../../lib/storage';
import { FloppyDisk, X } from '../../components/icons';
import { Select } from '../../components/Select';
import { ModalBackdrop, ModalPanel, MotionButton } from '../../components/motion';
import { POSTER_H, POSTER_W, drawPoster, loadPosterFonts, posterData, posterYears } from './poster';

type Variant = 'light' | 'dark';
type Status = { kind: 'idle' | 'busy' | 'done' | 'error'; text: string };

const prefersDark = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image could not be made.'))), 'image/png'));
}

/** Saves through the native Save dialog in the app, or as a download in a plain browser. Returns where it went. */
async function savePng(blob: Blob, name: string): Promise<string | null> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return invoke<string | null>('save_png', bytes, { headers: { 'x-file-name': name } });
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'your downloads';
}

/**
 * Record > Make my year poster: a preview of the year in review, a year and light/dark choice, and Save as PNG.
 */
export function PosterDialog({ onClose }: { onClose: () => void }) {
  const { state } = useApp();
  const { lang, progress } = useLang();
  const years = useMemo(() => posterYears(progress.activity), [progress.activity]);
  const [year, setYear] = useState(years[0]);
  const s = state.settings;
  const [variant, setVariant] = useState<Variant>(s.theme === 'system' ? (prefersDark() ? 'dark' : 'light') : s.theme);
  const [status, setStatus] = useState<Status>({ kind: 'idle', text: '' });
  // The preview is an <img> of the drawn canvas: browsers scale images down more cleanly than a canvas.
  const [preview, setPreview] = useState<string | null>(null);
  const drawn = preview !== null;
  const canvas = useRef<HTMLCanvasElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const data = useMemo(() => posterData(year, progress, lang.id, lang.cardView), [year, progress, lang]);

  useEffect(() => {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!ctx) return;
    let live = true;
    const look = { theme: variant, accent: s.accent, langName: lang.name, nativeName: lang.nativeName, lang: lang.id, made: new Date() };
    void loadPosterFonts(data, look).then(() => { if (live) { drawPoster(ctx, data, look); setPreview(ctx.canvas.toDataURL('image/png')); } });
    return () => { live = false; };
  }, [data, variant, s.accent, lang]);

  // A modal: the app behind it (below the title bar) is inert, focus starts inside and stays there, Escape closes, and focus returns
  // to the button that opened it.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Everything in the window except the title bar, so drag, minimize, maximize and close keep working.
    const shell = [...document.querySelectorAll('.window > :not(.titlebar)')];
    shell.forEach((el) => el.setAttribute('inert', ''));
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      // An open dropdown inside the dialog takes Escape first: it closes its list, not the dialog.
      if (e.key === 'Escape') { if (document.activeElement?.getAttribute('aria-expanded') === 'true') return; e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab' || !dialog.current) return;
      // Keep Tab inside the dialog.
      const items = [...dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex]:not([tabindex="-1"])')];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); shell.forEach((el) => el.removeAttribute('inert')); opener?.focus(); };
  }, [onClose]);

  const save = async () => {
    if (!canvas.current) return;
    setStatus({ kind: 'busy', text: 'Saving' });
    try {
      const where = await savePng(await toPng(canvas.current), `${lang.name.toLowerCase()}-${year}-${variant}.png`);
      setStatus(where ? { kind: 'done', text: `Saved to ${where}` } : { kind: 'idle', text: '' });
    } catch (e) {
      setStatus({ kind: 'error', text: `Could not save the poster. ${e instanceof Error ? e.message : String(e)}` });
    }
  };

  const empty = data.stats.daysStudied === 0;

  // Rendered into <body>, outside the app shell, so it is not made inert with it and no transformed ancestor
  // can trap its fixed position.
  return createPortal(
    <ModalBackdrop className="modal-backdrop below-titlebar" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <ModalPanel ref={dialog} className="modal poster-modal" role="dialog" aria-modal="true" aria-labelledby="poster-title">
        <div className="poster-preview">
          <canvas ref={canvas} width={POSTER_W} height={POSTER_H} hidden />
          {preview
            ? <img src={preview} width={POSTER_W} height={POSTER_H}
                alt={`Poster for ${year}: ${data.stats.daysStudied} days studied, longest streak ${data.stats.longestStreak} days, ${data.chars.length} characters learned`} />
            : <div className="poster-placeholder" role="status">Drawing the poster</div>}
        </div>
        <div className="poster-side form">
          <h1 id="poster-title">Your year poster</h1>
          <p className="muted">Your study record, streak, totals and the characters you learned, on one page.</p>
          {years.length > 1 && (
            <div className="field">
              <span className="field-label" id="poster-year-label">Year</span>
              <Select value={year} onChange={setYear} aria-labelledby="poster-year-label" options={years.map((y) => ({ value: y, label: String(y) }))} />
            </div>
          )}
          <div className="field">
            <span className="field-label" id="poster-look">Look</span>
            <div className="seg" role="group" aria-labelledby="poster-look">
              {(['light', 'dark'] as Variant[]).map((v) => (
                <MotionButton key={v} kind="tab" className={variant === v ? 'active' : ''} aria-pressed={variant === v} onClick={() => setVariant(v)}>
                  {v === 'light' ? 'Light' : 'Dark'}
                </MotionButton>
              ))}
            </div>
          </div>
          {empty && <p className="muted small">Nothing studied in {year} yet. The poster fills in as you go.</p>}
          <div className="row poster-actions">
            <MotionButton className="btn primary" onClick={() => void save()} disabled={status.kind === 'busy' || !drawn}><FloppyDisk />Save as PNG</MotionButton>
            <MotionButton ref={closeBtn} className="btn ghost" onClick={onClose}><X />Close</MotionButton>
          </div>
          <p className={`small poster-status ${status.kind === 'error' ? 'bad' : 'muted'}`} role="status" aria-live="polite">{status.text}</p>
        </div>
      </ModalPanel>
    </ModalBackdrop>,
    document.body,
  );
}
