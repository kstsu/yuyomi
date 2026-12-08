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
import { MINI_REQUEST, MINI_RESPONSE, parseMiniRequest } from '../lib/miniProtocol';
import { handleMiniRequest } from './miniHandler';
import { desktopConfig, dueTimes, studyStatus } from './desktopSync';
import { setHotkeyReport } from './hotkeyStatus';

const STATUS_DELAY_MS = 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  const dueAt = useMemo(() => dueTimes(progress.cards, lang.decks, level), [progress.cards, lang.decks, level]);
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
    const res = handleMiniRequest(req, latest.current);
    import('@tauri-apps/api/event')
      .then(({ emitTo }) => emitTo('mini', MINI_RESPONSE, res))
      .catch((e) => console.error('Could not answer the mini window', e));
  });

  // The native scheduler sent (or skipped, goal already met) today's reminder.
  useTauriEvent<unknown>('reminder-handled', (day) => {
    if (typeof day === 'string' && DAY_RE.test(day)) update((x) => (x.notifiedOn === day ? x : { ...x, notifiedOn: day }));
  });
}
