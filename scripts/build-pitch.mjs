// Builds src/data/ja/pitch.json (vocab id -> accent kernel positions) from the UniDic lexicon.
// Run: node scripts/build-pitch.mjs <path to unidic-cwj-3.1.0/lex_3_1.csv>
// UniDic (c) 2011-2021 The UniDic Consortium, used under its BSD license (see CREDITS.md).
// The CSV is treated as untrusted data: it is only parsed as text, never executed.
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const lexPath = process.argv[2];
if (!lexPath) { console.error('usage: node scripts/build-pitch.mjs <lex_3_1.csv>'); process.exit(1); }

const vocab = JSON.parse(readFileSync(new URL('../src/data/ja/vocab.json', import.meta.url), 'utf8'));

// Column positions in a UniDic 3.1 row: 4 MeCab columns, then 29 features.
const F = { pos2: 5, cForm: 9, lForm: 10, orth: 12, orthBase: 14, kanaBase: 25, aType: 28 };

const toKatakana = (s) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
const clean = (s) => s.replace(/[(（][^)）]*[)）]/g, '').replace(/\s+/g, '');
const SKIP = /[～〜~/／]/;

// Vocab key: written form + katakana reading, after dropping "(する)" style notes.
const wanted = new Map(); // "orth|reading" -> vocab ids
for (const v of vocab) {
  if (SKIP.test(v.w) || SKIP.test(v.r)) continue;
  const key = `${clean(v.w)}|${toKatakana(clean(v.r))}`;
  if (!clean(v.w) || !clean(v.r)) continue;
  wanted.set(key, [...(wanted.get(key) ?? []), v.id]);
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
  if (f[F.orth] !== f[F.orthBase]) continue; // dictionary form only
  if (f[F.cForm] !== '*' && !f[F.cForm].startsWith('終止形')) continue;
  if (f[F.kanaBase] !== f[F.lForm]) continue; // skip variant pronunciations (e.g. rendaku 橋 = バシ)
  const a = f[F.aType];
  if (!/^\d+(,\d+)*$/.test(a)) continue;
  const values = found.get(key) ?? new Set();
  values.add([...new Set(a.split(',').map(Number))].sort((x, y) => x - y).join(','));
  found.set(key, values);
}

const out = {}; let ambiguous = 0; let multi = 0;
const ambiguousList = [];
for (const [key, ids] of wanted) {
  const values = found.get(key);
  if (!values) continue;
  if (values.size !== 1) { ambiguous += ids.length; ambiguousList.push(key); continue; }
  const kernels = [...values][0].split(',').map(Number);
  if (kernels.length > 1) multi += ids.length;
  for (const id of ids) out[id] = kernels;
}
// Keep id order stable (vocab order) so rebuilds diff cleanly.
const ordered = {};
for (const v of vocab) if (out[v.id]) ordered[v.id] = out[v.id];
writeFileSync(new URL('../src/data/ja/pitch.json', import.meta.url), JSON.stringify(ordered) + '\n');
console.log(`vocab ${vocab.length}, with accent ${Object.keys(ordered).length}, several accents ${multi}, ambiguous (left out) ${ambiguous}`);
if (ambiguousList.length) console.log('ambiguous:', ambiguousList.join(' '));
