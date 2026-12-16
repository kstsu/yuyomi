// Builds src/data/ja/pitch.json (vocab id -> accent kernel positions) from the UniDic lexicon.
// Run: node scripts/build-pitch.mjs <path to unidic-cwj-3.1.0/lex_3_1.csv>
// UniDic (c) 2011-2021 The UniDic Consortium, used under its BSD license (see CREDITS.md).
// The CSV is treated as untrusted data: it is only parsed as text, never executed.
// Accents keep UniDic's order: the first one listed is the usual one and the app shows it first.
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const lexPath = process.argv[2];
if (!lexPath) { console.error('usage: node scripts/build-pitch.mjs <lex_3_1.csv>'); process.exit(1); }

const vocab = JSON.parse(readFileSync(new URL('../src/data/ja/vocab.json', import.meta.url), 'utf8'));

// Column positions in a UniDic 3.1 row: 4 MeCab columns, then 29 features.
const F = { pos2: 5, cForm: 9, lForm: 10, orth: 12, orthBase: 14, kanaBase: 25, aType: 28 };

const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
const clean = (s) => s.replace(/[(（][^)）]*[)）]/g, '').replace(/\s+/g, '');
const parts = (s) => s.split(/[;；]/).map(clean).filter(Boolean);
const moraCount = (kana) => [...kana].filter((c) => !/[ぁぃぅぇぉゃゅょゎァィゥェォャュョヮ]/.test(c)).length;
// UniDic spells the polite prefix お as 御 in its base form (お金 -> 御金).
const baseForm = (orth) => (orth.startsWith('お') ? `御${orth.slice(1)}` : orth);
const SKIP = /[～〜~/／]/;

// Vocab key: written form + katakana reading, after dropping "(する)" style notes.
// A word can list several writings and readings ("いく; ゆく"). The list shows the first reading, so that one is tried
// first; a later reading is only a fallback and only counts when it has as many morae (the accent must still fit).
const candidates = new Map(); // vocab id -> keys to try, in order
const wanted = new Set();
for (const v of vocab) {
  if (SKIP.test(v.w) || SKIP.test(v.r)) continue;
  const ws = parts(v.w); const rs = parts(v.r).map(toKatakana);
  if (!ws.length || !rs.length) continue;
  const keys = [];
  for (const [i, r] of rs.entries()) {
    if (i > 0 && moraCount(r) !== moraCount(rs[0])) continue;
    for (const w of ws) keys.push(`${w}|${r}`);
  }
  candidates.set(v.id, keys);
  for (const k of keys) wanted.add(k);
}

function splitCsv(line) {
  const out = []; let cur = ''; let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
}

const found = new Map(); // key -> Set of kernel lists ("1,0"); more than one set means ambiguous
const rl = createInterface({ input: createReadStream(lexPath, 'utf8'), crlfDelay: Infinity });
for await (const line of rl) {
  const f = splitCsv(line);
  if (f.length < 33) continue;
  const key = `${f[F.orth]}|${f[F.lForm]}`;
  if (!wanted.has(key)) continue;
  if (f[F.pos2] === '固有名詞') continue; // names (e.g. the surname 橋) are not common vocabulary
  if (f[F.orth] !== f[F.orthBase] && baseForm(f[F.orth]) !== f[F.orthBase]) continue; // dictionary form only
  if (f[F.cForm] !== '*' && !f[F.cForm].startsWith('終止形')) continue;
  if (f[F.kanaBase] !== f[F.lForm]) continue; // skip variant pronunciations (e.g. rendaku 橋 = バシ)
  const a = f[F.aType];
  if (!/^\d+(,\d+)*$/.test(a)) continue;
  const values = found.get(key) ?? new Set();
  values.add([...new Set(a.split(',').map(Number))].join(','));
  found.set(key, values);
}

const out = {}; let ambiguous = 0; let multi = 0;
const ambiguousList = [];
for (const [id, keys] of candidates) {
  const key = keys.find((k) => found.has(k));
  if (!key) continue;
  const values = found.get(key);
  if (values.size !== 1) { ambiguous++; ambiguousList.push(key); continue; }
  const kernels = [...values][0].split(',').map(Number);
  if (kernels.length > 1) multi++;
  out[id] = kernels;
}
// Keep id order stable (vocab order) so rebuilds diff cleanly.
const ordered = {};
for (const v of vocab) if (out[v.id]) ordered[v.id] = out[v.id];
writeFileSync(new URL('../src/data/ja/pitch.json', import.meta.url), JSON.stringify(ordered) + '\n');
console.log(`vocab ${vocab.length}, with accent ${Object.keys(ordered).length}, several accents ${multi}, ambiguous (left out) ${ambiguous}`);
if (ambiguousList.length) console.log('ambiguous:', ambiguousList.join(' '));
