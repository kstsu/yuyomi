/**
 * The main window's link to the native desktop features (hotkeys, mini window, nudges, daily reminder):
 * - pushes the desktop settings whenever they change (hotkeys re-register live) and keeps the hotkey report current;
 * - pushes a small study summary (due times, today's answers) for the scheduler in Rust;
 * - answers the mini window's requests from the store, which stays the only writer of progress;
 * - records that the daily reminder was handled, so it is never sent twice.
 * Does nothing outside the desktop app.
 */
import { useEffect, useMemo, useRef } from 'react';
import { useApp, useLang } from '../lib/store';
import { isTauri } from '../lib/env';
import { MINI_REQUEST, MINI_RESPONSE, parseMiniRequest, type MiniRequest } from '../lib/miniProtocol';
import { handleMiniRequest } from './miniHandler';
import { hasBuiltInCard } from './builtInCards';
import { isDayKey } from '../lib/dates';
import type { LangId } from '../lib/types';
import { desktopConfig, dueTimes, studyStatus } from './desktopSync';
import { setHotkeyReport } from './hotkeyStatus';
import { enabledDeckIds, studySource, type StudySource } from '../lib/customDecks';
import { ensureDecks, loadedDecks } from '../lib/deckStore';
import type { MainContext } from './miniHandler';

const STATUS_DELAY_MS = 1000;

/** Subscribes to a Tauri event; the async listen() may resolve after the effect was already cleaned up. */
function useTauriEvent<T>(name: string, on: (payload: T) => void) {
  const onRef = useRef(on);
  useEffect(() => { onRef.current = on; });
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    import('@tauri-apps/api/event')
      .then(({ listen }) => listen<T>(name, (e) => onRef.current(e.payload)))
      .then((un) => { if (cancelled) un(); else unlisten = un; })
      .catch((e) => console.error(`Could not listen for ${name}`, e));
    return () => { cancelled = true; unlisten?.(); };
  }, [name]);
}

export function useDesktopBridge() {
  const { state, update } = useApp();
  const { lang, progress } = useLang();
  const level = state.settings.level;

  // Settings → native. The key only changes when a field it sends changes, so other settings don't re-register hotkeys.
  const configKey = JSON.stringify(desktopConfig(state.settings));
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    import('@tauri-apps/api/core')
      .then(({ invoke }) => invoke('desktop_configure', { config: JSON.parse(configKey) as unknown }))
      .then((report) => { if (!cancelled) setHotkeyReport(report); })
      .catch((e) => console.error('Could not apply the desktop settings', e));
    return () => { cancelled = true; };
  }, [configKey]);

  // Study summary → native, debounced (answers arrive in bursts). Due times only change with the cards.
  const ownDecks = useMemo(() => enabledDeckIds(progress.decks), [progress.decks]);
  const dueAt = useMemo(() => dueTimes(progress.cards, lang.decks, level, ownDecks), [progress.cards, lang.decks, level, ownDecks]);
  const status = studyStatus(state, dueAt);
  const statusRef = useRef(status);
  useEffect(() => { statusRef.current = status; });
  const statusKey = `${status.day}|${status.reviewsToday}|${status.reminderSentOn ?? ''}`;
  useEffect(() => {
    if (!isTauri()) return;
    const t = window.setTimeout(() => {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('desktop_status', { status: statusRef.current }))
        .catch((e) => console.error('Could not send the study status', e));
    }, STATUS_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [dueAt, statusKey]);

  // Mini window requests. Read through a ref so the listener (registered once) always sees the latest state.
  const latest = useRef({ state, lang, update });
  useEffect(() => { latest.current = { state, lang, update }; });
  useTauriEvent<unknown>(MINI_REQUEST, (raw) => {
    const req = parseMiniRequest(raw);
    if (!req) return;
    Promise.all([loadOwnDecks(latest.current), checkOtherLangCard(req, latest.current.lang.id), import('@tauri-apps/api/event')])
      .then(([, otherLangCard, { emitTo }]) => emitTo('mini', MINI_RESPONSE, handleMiniRequest(req, { ...withOwnDecks(latest.current), otherLangCard })))
      .catch((e) => console.error('Could not answer the mini window', e));
  });

  // The native scheduler sent (or skipped, goal already met) today's reminder.
  useTauriEvent<unknown>('reminder-handled', (day) => {
    if (isDayKey(day)) update((x) => (x.notifiedOn === day ? x : { ...x, notifiedOn: day }));
  });
}

/**
 * Quick review studies the learner's own decks too: when any are on, their file is loaded first (once; it stays
 * loaded). If it cannot be read, quick review goes on with the built-in cards.
 */
function loadOwnDecks(ctx: MainContext): Promise<void> {
  const decks = ctx.state.progress[ctx.lang.id]?.decks;
  return decks?.some((d) => d.enabled) ? ensureDecks(ctx.lang.id) : Promise.resolve();
}

/** An add from look-up for the language that is not active is checked against that language's lists, read only then. */
function checkOtherLangCard(req: MiniRequest, active: LangId): Promise<MainContext['otherLangCard']> {
  if (req.kind !== 'add' || req.lang === active) return Promise.resolve(undefined);
  const { lang, cardId } = req;
  return hasBuiltInCard(lang, cardId).then(
    (known) => ({ lang, cardId, known }),
    (e: unknown) => {
      console.error('Could not read the word list for the mini window', e);
      return { lang, cardId, known: null };
    },
  );
}

function withOwnDecks(ctx: MainContext): MainContext {
  const decks = ctx.state.progress[ctx.lang.id]?.decks;
  const content = loadedDecks(ctx.lang.id);
  if (!content || !decks?.some((d) => d.enabled)) return ctx;
  const study: StudySource = studySource(ctx.lang.decks, ctx.lang.cardView, decks, content);
  return { ...ctx, study };
}
