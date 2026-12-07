// Builds native-speaker audio manifests (src/data/<lang>/audio.json) from openly licensed recordings:
//  - Lingua Libre word recordings on Wikimedia Commons (per-file license, CC0 / CC BY / CC BY-SA only)
//  - Tatoeba sentence audio (per-recording license, CC0 / CC BY 4.0 / CC BY-SA 4.0 only)
// Audio files are NOT bundled: the app downloads them on demand or as a "native audio pack".
// Invoked from build-data.mjs (`npm run data` or `node scripts/build-data.mjs audio`).
import { writeFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const UA = 'learn-languages-data-builder/0.1 (open-source study app)';
const API = 'https://commons.wikimedia.org/w/api.php';
const OPEN = /^(CC0|CC BY(-SA)? \d(\.\d)?|CC BY(-SA)? 4\.0|Public domain)$/i;

async function api(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', ...params });
  for (let i = 0; i < 8; i++) {
    await new Promise((res) => setTimeout(res, 400)); // be polite to the Commons API
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (r.ok) return r.json();
    console.warn('commons API', r.status, 'retrying…');
    await new Promise((res) => setTimeout(res, (Number(r.headers.get('retry-after')) || 10 * (i + 1)) * 1000));
  }
  throw new Error('commons api failed');
}

const stripHtml = (s) => (s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/** All Lingua Libre files for a language, with license + author. */
async function linguaLibre(code) {
  const titles = [];
  let cont;
  do {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: `Category:Lingua Libre pronunciation-${code}`, cmtype: 'file', cmlimit: '500', ...(cont ? { cmcontinue: cont } : {}) });
    titles.push(...j.query.categorymembers.map((m) => m.title));
    cont = j.continue?.cmcontinue;
  } while (cont);
  const out = [];
  console.log(`${code}: ${titles.length} Lingua Libre files, fetching licenses…`);
  for (let i = 0; i < titles.length; i += 50) {
    if (i % 1000 === 0) console.log(`  ${i}/${titles.length}`);
    const j = await api({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata|size', titles: titles.slice(i, i + 50).join('|') });
    for (const p of Object.values(j.query.pages)) {
      const ii = p.imageinfo?.[0];
      if (!ii) continue;
      const m = ii.extmetadata ?? {};
      const license = stripHtml(m.LicenseShortName?.value);
      const name = p.title.replace(/^File:LL-Q\d+ \([a-z]+\)-/, '').replace(/\.[a-z0-9]+$/i, '');
      const dash = name.indexOf('-');
      if (dash < 0) continue;
      out.push({
        speaker: name.slice(0, dash).trim(), word: name.slice(dash + 1).trim().normalize('NFC'),
        url: ii.url.split('?')[0], page: ii.descriptionurl, license, author: stripHtml(m.Artist?.value) || name.slice(0, dash), bytes: ii.size,
      });
    }
  }
  return out;
}

const norm = (s) => s.normalize('NFKC').replace(/[\s、。，．,.!?！？「」"'…~〜・]/g, '');

function tatoeba(lang) {
  const dir = mkdtempSync(join(tmpdir(), 'tatoeba-'));
  execSync(`curl -sL -o a.tar.bz2 https://downloads.tatoeba.org/exports/sentences_with_audio.tar.bz2 && tar xjf a.tar.bz2`, { cwd: dir });
  execSync(`curl -sL -o s.tsv.bz2 https://downloads.tatoeba.org/exports/per_language/${lang}/${lang}_sentences.tsv.bz2 && bunzip2 -f s.tsv.bz2`, { cwd: dir });
  const audio = new Map();
  for (const line of readFileSync(`${dir}/sentences_with_audio.csv`, 'utf8').split('\n')) {
    const [sid, aid, user, license] = line.split('\t');
    if (license && /^(CC BY 4\.0|CC BY-SA 4\.0|CC0 1\.0)$/.test(license) && !audio.has(sid)) audio.set(sid, { aid, user, license });
  }
  const byText = new Map();
  for (const line of readFileSync(`${dir}/s.tsv`, 'utf8').split('\n')) {
    const [sid, , text] = line.split('\t');
    const a = audio.get(sid);
    if (a && text) byText.set(norm(text), {
      url: `https://tatoeba.org/audio/download/${a.aid}`, page: `https://tatoeba.org/sentences/show/${sid}`,
      license: a.license, author: a.user, speaker: a.user,
    });
  }
  return byText;
}

/**
 * @param lang 'ja' | 'ko'
 * @param words [{key, w, r}] vocabulary
 * @param sentences string[] sentence texts used by the app
 */
export async function buildAudio(lang, words, sentences, outUrl) {
  const code = lang === 'ja' ? 'jpn' : 'kor';
  const cacheFile = join(tmpdir(), `lingualibre-${code}.json`);
  let all;
  try { all = JSON.parse(readFileSync(cacheFile, 'utf8')); } catch { all = await linguaLibre(code); writeFileSync(cacheFile, JSON.stringify(all)); }
  const ll = all.filter((x) => OPEN.test(x.license));
  const licenses = {}; for (const x of all) licenses[x.license] = (licenses[x.license] ?? 0) + 1;
  console.log(`${code} Lingua Libre licenses:`, JSON.stringify(licenses));
  const byWord = new Map();
  for (const x of ll) {
    const list = byWord.get(x.word) ?? [];
    if (list.length < 2 && !list.some((y) => y.speaker === x.speaker)) list.push(x);
    byWord.set(x.word, list);
  }
  const manifest = {};
  let wordHits = 0;
  for (const v of words) {
    // Japanese: match the written form; match by reading only for kana-only words (avoids homophones).
    const hit = byWord.get(v.w);
    if (hit) { manifest[v.w] = hit.map(({ word, bytes, ...rest }) => ({ ...rest, b: bytes, src: 'Lingua Libre' })); wordHits++; }
  }
  const tat = tatoeba(code);
  let sentHits = 0;
  for (const s of sentences) {
    const hit = tat.get(norm(s));
    if (hit) { manifest[s] = [{ ...hit, src: 'Tatoeba' }]; sentHits++; }
  }
  writeFileSync(outUrl, JSON.stringify(manifest));
  const files = Object.values(manifest).flat();
  const totalBytes = files.length + ' files, ~' + Math.round(files.reduce((n, f) => n + (f.b ?? 150000), 0) / 1e6) + ' MB';
  console.log(`${lang} audio: ${ll.length} open LL files; words ${wordHits}/${words.length} (${(100 * wordHits / words.length).toFixed(1)}%), sentences ${sentHits}/${sentences.length} (${(100 * sentHits / Math.max(1, sentences.length)).toFixed(1)}%), files ${totalBytes}`);
  return { wordHits, words: words.length, sentHits, sentences: sentences.length };
}
