import type { ReactNode } from 'react';
import { Microphone, SpeakerHigh } from './icons';
import { speak } from '../lib/tts';
import { openExternal, isHttpsUrl } from '../lib/openExternal';
import { useApp, useLang } from '../lib/store';
import { BarFill, MotionButton, Skel } from './motion';
import { useNativeAudio } from '../languages/useNativeAudio';

/** How a word that is already on screen is read: its reading, pronunciation and romanization, according to settings. */
export function Reading({ w, r }: { w: string; r: string }) {
  const { state } = useApp();
  const { lang } = useLang();
  const { showFurigana, showRomaji } = state.settings;
  const hint = showFurigana ? lang.pronunciationHint?.(w) : null;
  return (
    <>
      {showFurigana && w !== r && <span lang={lang.id}>{r}</span>}
      {hint && <span lang={lang.id} title="How it is pronounced">[{hint}]</span>}
      {showRomaji && <span>{lang.romanize(r)}</span>}
    </>
  );
}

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
      {showRomaji && <span className="romaji" lang="en">{lang.romanize(r)}</span>}
    </span>
  );
}

/** The same header on every page: title, an optional one-line description and optional actions. */
export function PageHeader({ title, sub, actions, titleLang }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; titleLang?: string }) {
  return (
    <header className="page-head">
      <div>
        <h1 lang={titleLang}>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

/** A composed empty state that says what to do next. */
export function EmptyState({ icon, title, children, actions }: { icon: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

/** Loading placeholder shaped like a page: a header and content blocks. */
export function PageSkeleton() {
  return (
    <div className="skeleton-page" role="status" aria-label="Loading">
      <Skel className="title" />
      <Skel className="line" style={{ width: '40%' }} />
      <div className="skeleton-row"><Skel className="tall" /><Skel className="tall" /></div>
      <Skel className="block" />
    </div>
  );
}

/** Loading placeholder for a few lines of text inside a panel. */
export function LineSkeleton({ lines = 2, label = 'Loading' }: { lines?: number; label?: string }) {
  return (
    <div className="stack" role="status" aria-label={label} style={{ gap: 8, marginBottom: 12 }}>
      {Array.from({ length: lines }, (_, i) => <Skel key={i} className="line" style={{ width: `${70 - i * 18}%` }} />)}
    </div>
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
    <MotionButton type="button" className="icon-btn" onClick={() => speak(text, 1, nativeKey)} aria-label={`${label}: ${text}`} title={label}>
      <SpeakerHigh />
    </MotionButton>
    {credit && <NativeCredit k={nativeKey ?? text} />}
    </>
  );
}

/** Speaker credit for a native recording, if one exists for this text. */
export function NativeCredit({ k }: { k: string }) {
  const { state } = useApp();
  const { lang } = useLang();
  const rec = useNativeAudio(lang.id)[k]?.[0];
  if (!rec || state.settings.audioSource !== 'auto') return null;
  return (
    <ExternalLink className="credit" href={rec.page} title={`Native recording from ${rec.src}`}>
      Recorded by {rec.speaker || rec.author} ({rec.license}, {rec.src})
    </ExternalLink>
  );
}

/** `compact` renders an icon button (for table rows); the accessible name stays "Practice saying it". */
export function PracticeButton({ text, reading, meaning, compact = false }: { text: string; reading: string; meaning?: string; compact?: boolean }) {
  const { nav } = useApp();
  const go = () => nav('pronunciation', { target: { text, reading, meaning, alternatives: [text] } });
  if (compact) {
    return <MotionButton type="button" className="icon-btn" onClick={go} aria-label={`Practice saying it: ${text}`} title="Practice saying it"><Microphone /></MotionButton>;
  }
  return (
    <MotionButton type="button" className="btn small" onClick={go}>
      <Microphone />Practice saying it
    </MotionButton>
  );
}

export function Ring({ value, max, label, size = 96 }: { value: number; max: number; label: string; size?: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = size / 2 - 6, c = 2 * Math.PI * r;
  return (
    <figure className="ring" aria-label={`${label}: ${value} of ${max}`}>
      <div className="ring-wrap">
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className="ring-bg" />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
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
      <BarFill pct={pct} />
    </div>
  );
}
