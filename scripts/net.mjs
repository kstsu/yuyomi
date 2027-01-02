// Shared helpers for the data scripts: polite fetching with retries, and an on-disk cache.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

/** `--refresh` ignores cached downloads and fetches everything again. */
export const REFRESH = process.argv.includes('--refresh');

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

/** Retry-After is either a number of seconds or an HTTP date. Returns milliseconds, or null. */
export function retryAfterMs(header, now = Date.now()) {
  if (!header) return null;
  const secs = Number(header);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const at = Date.parse(header);
  return Number.isFinite(at) ? Math.max(0, at - now) : null;
}

/** 408, 429 and 5xx are worth retrying; other 4xx (404, 403, …) will not get better. */
export const isRetryableStatus = (s) => s === 408 || s === 429 || s >= 500;

/**
 * fetch with exponential backoff (1s, 2s, 4s … capped at 60s), honoring Retry-After, retrying network errors,
 * and failing fast on non-retryable 4xx. Resolves with the Response, or null for a 404 when `allow404` is set.
 */
export async function fetchRetry(url, { headers = {}, retries = 6, allow404 = false } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let wait = Math.min(60_000, 1000 * 2 ** attempt);
    try {
      const r = await fetch(url, { headers });
      if (r.ok) return r;
      if (r.status === 404 && allow404) return null;
      if (!isRetryableStatus(r.status)) throw Object.assign(new Error(`HTTP ${r.status} for ${url}`), { fatal: true });
      wait = Math.max(wait, retryAfterMs(r.headers.get('retry-after')) ?? 0);
      lastErr = new Error(`HTTP ${r.status} for ${url}`);
    } catch (e) {
      if (e.fatal) throw e;
      lastErr = e; // network error: DNS, reset, timeout…
    }
    if (attempt < retries) {
      console.warn(`${lastErr.message}; retry ${attempt + 1}/${retries} in ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
  throw new Error(`giving up on ${url}: ${lastErr?.message ?? lastErr}`);
}

const CACHE_DIR = new URL('../.cache/data/', import.meta.url);

/** Text of a URL, cached on disk (.cache/data, git-ignored) unless --refresh. A 404 resolves to null and is cached too. */
export async function cachedText(url, opts) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(fileURLToPath(CACHE_DIR), createHash('sha1').update(url).digest('hex'));
  if (!REFRESH && existsSync(file)) {
    const t = readFileSync(file, 'utf8');
    return t === '\u0000404' ? null : t;
  }
  const r = await fetchRetry(url, { ...opts, allow404: true });
  const t = r ? await r.text() : null;
  writeFileSync(file, t ?? '\u0000404');
  return t;
}

/** Bytes of a pinned file, cached on disk. Anything whose SHA-256 differs from the pinned one is refused. */
export async function pinnedBytes(url, sha256) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const file = join(fileURLToPath(CACHE_DIR), sha256);
  const cached = !REFRESH && existsSync(file);
  const bytes = cached ? readFileSync(file) : Buffer.from(await (await fetchRetry(url)).arrayBuffer());
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (actual !== sha256) throw new Error(`${url} has SHA-256 ${actual}, expected ${sha256}`);
  if (!cached) writeFileSync(file, bytes);
  return bytes;
}
