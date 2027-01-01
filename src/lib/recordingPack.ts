import { cacheNative, SlowDown } from './audio';
import type { NativeRecording } from './types';

export interface PackProgress {
  done: number;
  total: number;
  errors: { rec: NativeRecording; message: string }[];
  /** When the download goes on by itself (ms since the epoch), during a wait the server asked for. Null for short waits. */
  resumesAt: number | null;
}

/** Shorter waits are over before a message about them could be read. */
const REPORT_WAIT_FROM_MS = 5000;

/** Resolves after `ms`, or as soon as `signal` is aborted. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

/**
 * Downloads `list` one by one until it is finished or `signal` is aborted. A failed file is collected so it can be
 * retried later. When the server asks the app to slow down, the download waits that long and tries the same file again.
 */
export async function downloadRecordings(list: readonly NativeRecording[], signal: AbortSignal, onProgress: (p: PackProgress) => void): Promise<void> {
  const errors: PackProgress['errors'] = [];
  let done = 0;
  const report = (resumesAt: number | null = null) => onProgress({ done, total: list.length, errors: [...errors], resumesAt });
  report();
  while (done < list.length && !signal.aborted) {
    const rec = list[done];
    try {
      await cacheNative(rec.url);
    } catch (e) {
      if (e instanceof SlowDown) {
        const ms = Math.max(1, e.seconds) * 1000;
        if (ms >= REPORT_WAIT_FROM_MS) report(Date.now() + ms);
        await pause(ms, signal);
        continue;
      }
      errors.push({ rec, message: e instanceof Error ? e.message : String(e) });
    }
    done++;
    report();
  }
}
