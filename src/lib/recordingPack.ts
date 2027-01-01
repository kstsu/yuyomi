import { cacheNative, SlowDown } from './audio';
import type { NativeRecording } from './types';

export interface PackProgress {
  done: number;
  total: number;
  errors: { rec: NativeRecording; message: string }[];
  resumesAt: number | null;
}

const REPORT_WAIT_FROM_MS = 5000;

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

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
