// Regenerates src/data/ja/*.json from openly-licensed upstream sources.
// Run: npm run data   (needs internet). See CREDITS.md for licenses.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { buildAudio } from './audio-data.mjs';
import { cachedText } from './net.mjs';

// Upstream sources are pinned to commit SHAs so a rebuild is reproducible (versions are recorded in CREDITS.md).
// To update: look up the new commit (`git ls-remote <repo> HEAD`), change the SHA here and in CREDITS.md, rebuild, review the diff.
// Flags: `audio` rebuilds only the audio manifests; `--refresh` ignores the download cache in .cache/.
const PZDA_SHA = '261e8ae808b743c64a29f43ec91d586ea655a4c6';
const KANJI_DATA_SHA = '00fd7079c3890f430759536f91aa5e854ec0ca4f';
const ANKI_JLPT_SHA = '1ad66734417aca9dbcca6b2d5ee440cb13ab3ba0';
const KANJIVG_SHA = '9b39713b8901dbd8ac7fc69d27935168e3e44553';

// `node scripts/build-data.mjs audio` rebuilds only the native-audio manifests.
const audioOnly = process.argv[2] === 'audio';
if (audioOnly) { await audioManifests(); process.exit(0); }

async function audioManifests() {
  const grammarSentences = (file) => [...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/\{ ja: '((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
  for (const lang of ['ja', 'ko']) {
    const dir = new URL(`../src/data/${lang}/`, import.meta.url);
    const vocab = JSON.parse(readFileSync(new URL('vocab.json', dir), 'utf8'));
    const sentences = [...new Set([...vocab.filter((v) => v.ex).map((v) => v.ex.s), ...grammarSentences(`../src/data/${lang}/grammar.ts`)])];
    await buildAudio(lang, vocab, sentences, new URL('audio.json', dir));
  }
}

const OUT = new URL('../src/data/ja/', import.meta.url);
const OUT_KO = new URL('../src/data/ko/', import.meta.url);
const PZDA_URL = (f) => `https://raw.githubusercontent.com/munhkuu/pzda/${PZDA_SHA}/assets/js/data/${f}.js`;
const KANJI_URL = `https://raw.githubusercontent.com/davidluzgouveia/kanji-data/${KANJI_DATA_SHA}/kanji.json`;
const VOCAB_URL = (n) => `https://raw.githubusercontent.com/jamsinclair/open-anki-jlpt-decks/${ANKI_JLPT_SHA}/src/n${n}.csv`;
const KVG_URL = (cp) => `https://raw.githubusercontent.com/KanjiVG/kanjivg/${KANJIVG_SHA}/kanji/${cp}.svg`;

/** Text of a URL (null on 404); retried with backoff and cached on disk. */
const text = (url) => cachedText(url);

function parseCsv(src) {
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// ---------- vocab ----------
const vocab = [];
const seen = new Set();
for (const n of [5, 4]) {
  const rows = parseCsv(await text(VOCAB_URL(n))).slice(1);
  for (const [w, r, m] of rows) {
    if (!w || !r) continue;
    const key = w + '|' + r;
    if (seen.has(key)) continue;
    seen.add(key);
    vocab.push({ id: `v${n}-${vocab.length}`, w, r, m, level: n });
  }
}
// hand-written example sentences (see src/data/ja/vocab-examples.json)
const exPath = new URL('vocab-examples.json', OUT);
const examples = existsSync(exPath) ? JSON.parse(readFileSync(exPath, 'utf8')) : {};
for (const v of vocab) if (examples[v.w]) { const e = examples[v.w]; v.ex = { s: e.ja, r: e.r, en: e.en }; }
writeFileSync(new URL('vocab.json', OUT), JSON.stringify(vocab));
console.log('vocab', vocab.length);

// ---------- kanji ----------
const all = JSON.parse(await text(KANJI_URL));
const kanji = [];
for (const [k, d] of Object.entries(all)) {
  if (d.jlpt_new !== 5 && d.jlpt_new !== 4) continue;
  const meanings = d.meanings.filter((m) => !/radical/i.test(m));
  const exs = vocab.filter((v) => v.w.includes(k) && v.w !== k)
    .sort((a, b) => b.level - a.level || a.w.length - b.w.length).slice(0, 3)
    .map((v) => ({ w: v.w, r: v.r, m: v.m }));
  kanji.push({ k, level: d.jlpt_new, strokes: d.strokes, freq: d.freq ?? 9999,
    meanings, on: d.readings_on ?? [], kun: d.readings_kun ?? [], examples: exs });
}
kanji.sort((a, b) => b.level - a.level || a.freq - b.freq);
writeFileSync(new URL('kanji.json', OUT), JSON.stringify(kanji));
console.log('kanji', kanji.length);

// ---------- Korean vocabulary (PZDA, MIT; headwords from NIKL list, KOGL Type 1) ----------
// Grade A (≈TOPIK 1–2) → level 1, grade B (≈TOPIK 3–4) → level 3.
const ko = [];
const koSeen = new Set();
for (const [file, level] of [['vocabulary-12', 1], ['vocabulary-34', 3]]) {
  const src = await text(PZDA_URL(file));
  const arr = JSON.parse(src.slice(src.indexOf('= [') + 2, src.lastIndexOf(']') + 1));
  for (const x of arr) {
    if (!x.ko || !x.en || koSeen.has(x.ko + '|' + x.en)) continue;
    koSeen.add(x.ko + '|' + x.en);
    ko.push({ id: `k${level}-${ko.length}`, w: x.ko, r: x.ko, m: x.en, level, ...(x.ex ? { ex: { s: x.ex, r: x.ex, en: x.exEn } } : {}) });
  }
}
writeFileSync(new URL('vocab.json', OUT_KO), JSON.stringify(ko));
console.log('ko vocab', ko.length);

// ---------- strokes (KanjiVG) ----------
const chars = [];
for (let c = 0x3041; c <= 0x3094; c++) chars.push(String.fromCodePoint(c));
for (let c = 0x30a1; c <= 0x30f4; c++) chars.push(String.fromCodePoint(c));
chars.push('ー');
for (const k of kanji) chars.push(k.k);
const strokes = {};
let i = 0;
async function worker() {
  while (i < chars.length) {
    const ch = chars[i++];
    const cp = ch.codePointAt(0).toString(16).padStart(5, '0');
    const svg = await text(KVG_URL(cp));
    if (!svg) continue;
    strokes[ch] = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  }
}
await Promise.all(Array.from({ length: 12 }, worker));
writeFileSync(new URL('strokes.json', OUT), JSON.stringify(strokes));
console.log('strokes', Object.keys(strokes).length, 'of', chars.length);

await audioManifests();
