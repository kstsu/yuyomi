import type { ReactNode } from 'react';
import { speak } from '../lib/tts';
import { openExternal, isHttpsUrl } from '../lib/openExternal';
import { useApp, useLang } from '../lib/store';

/** Shows a word with its reading aid (furigana) / romanization according to settings. */
export function JpText({ w, r, size }: { w: string; r: string; size?: 'lg' | 'xl' }) {
  const { state } = useApp();
  const { lang } = useLang();
  const { showFurigana, showRomaji } = state.settings;
  const cls = `jp ${size ?? ''}`;
  return (
    <span className="jptext" lang={lang.id}>
      {showFurigana && w !== r ? <ruby className={cls}>{w}<rt>{r}</rt></ruby> : <span className={cls}>{w}</span>}
      {showFurigana && lang.pronunciationHint?.(w) && <span className="romaji" title="How it is pronounced">[{lang.pronunciationHint(w)}]</span>}
      {showRomaji && <span className="romaji">{lang.romanize(r)}</span>}
    </span>
  );
}

/** A link that opens in the system browser. (`target="_blank"` does nothing inside the Tauri webview.) */
export function ExternalLink({ href, children, className, title }: { href: string; children: ReactNode; className?: string; title?: string }) {
  if (!isHttpsUrl(href)) return <span className={className}>{children}</span>;
  return (
    <a className={className} href={href} title={title} rel="noreferrer noopener"
      onClick={(e) => { e.preventDefault(); void openExternal(href).catch((err) => console.error('Could not open link', err)); }}
      onAuxClick={(e) => e.preventDefault()}>
      {children}
    </a>
  );
}

/** Plays `text`; `nativeKey` (the written form) is used to find a native-speaker recording. */
export function SpeakButton({ text, nativeKey, label = 'Play audio', credit = false }: { text: string; nativeKey?: string; label?: string; credit?: boolean }) {
  return (
    <>
    <button type="button" className="icon-btn" onClick={() => speak(text, 1, nativeKey)} aria-label={`${label}: ${text}`} title={label}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/></svg>
    </button>
    {credit && <NativeCredit k={nativeKey ?? text} />}
    </>
  );
}

/** Speaker credit for a native recording, if one exists for this text. */
export function NativeCredit({ k }: { k: string }) {
  const { state } = useApp();
  const { lang } = useLang();
  const rec = lang.nativeAudio[k]?.[0];
  if (!rec || state.settings.audioSource !== 'auto') return null;
  return (
    <ExternalLink className="credit" href={rec.page} title={`Native recording from ${rec.src}`}>
      Recording: {rec.speaker || rec.author} · {rec.license} · {rec.src}
    </ExternalLink>
  );
}

export function PracticeButton({ text, reading, meaning }: { text: string; reading: string; meaning?: string }) {
  const { nav } = useApp();
  return (
    <button type="button" className="btn small" onClick={() => nav('pronunciation', { target: { text, reading, meaning, alternatives: [text] } })}>
      Practice saying it
    </button>
  );
}

export function Ring({ value, max, label, size = 96 }: { value: number; max: number; label: string; size?: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = size / 2 - 8, c = 2 * Math.PI * r;
  return (
    <figure className="ring" style={{ width: size }} aria-label={`${label}: ${value} of ${max}`}>
      <div className="ring-wrap">
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="ring-val"><span>{value}<small>/{max}</small></span></div>
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="pbar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
