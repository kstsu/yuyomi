// Builds src/data/ja/lookup.tsv, the word list Look up falls back to after the course words.
// Run: node scripts/build-lookup.mjs
// Source: the common words of JMdict (c) EDRDG, CC BY-SA 4.0 (see CREDITS.md), as JSON from scriptin/jmdict-simplified.
// One word per line: word, reading, other spellings (any number), meaning, separated by tabs.
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { pinnedBytes } from './net.mjs';

const VERSION = '3.6.2+20261228215504';
const SHA256 = 'c6fd236a109654a19aeefac0f053f4839b0061b2ef466c0d224c57139ac57d32';
const URL_JSON = `https://github.com/scriptin/jmdict-simplified/releases/download/${encodeURIComponent(VERSION)}/jmdict-eng-common-${encodeURIComponent(VERSION)}.json.tgz`;

/** Everyday words JMdict does not count as common, written for this app. */
const EXTRA = [
  ['ごめんなさい', 'ごめんなさい', 'ご免なさい', '御免なさい', "I'm sorry"],
  ['推し', 'おし', 'favourite (idol, character or member of a group), the one you support'],
];

const MAX_SENSES = 3;
const MAX_GLOSSES = 3;
const OLD_SENSE = new Set(['arch', 'obs', 'rare', 'dated']);

/** The only file in a .tar: a 512-byte header with the size in octal at byte 124, then the content. */
function onlyFile(tar) {
  const size = parseInt(tar.toString('latin1', 124, 136), 8);
  return tar.toString('utf8', 512, 512 + size);
}

const firstCommon = (forms) => forms.find((f) => f.common) ?? forms[0];
const appliesTo = (kana, word) => kana.appliesToKanji.includes('*') || kana.appliesToKanji.includes(word);

function meaningOf(senses) {
  const current = senses.filter((s) => !s.misc.some((m) => OLD_SENSE.has(m)));
  return (current.length ? current : senses)
    .slice(0, MAX_SENSES)
    .map((s) => s.gloss.slice(0, MAX_GLOSSES).map((g) => g.text).join(', '))
    .join('; ');
}

function line({ kanji, kana, sense }) {
  const usuallyKana = kanji.length === 0 || sense[0].misc.includes('uk');
  const written = usuallyKana ? null : firstCommon(kanji).text;
  const reading = firstCommon(written ? kana.filter((k) => appliesTo(k, written)) : kana)?.text ?? kana[0].text;
  const word = written ?? reading;
  const others = [...kanji, ...kana].map((f) => f.text).filter((t) => t !== word && t !== reading);
  return [word, reading, ...new Set(others), meaningOf(sense)].map((s) => s.replace(/\s+/g, ' ')).join('\t');
}

const { words } = JSON.parse(onlyFile(gunzipSync(await pinnedBytes(URL_JSON, SHA256))));
const tsv = `${[...words.map(line), ...EXTRA.map((fields) => fields.join('\t'))].join('\n')}\n`;
writeFileSync(new URL('../src/data/ja/lookup.tsv', import.meta.url), tsv);
console.log(`${words.length + EXTRA.length} words, ${(Buffer.byteLength(tsv) / 1e6).toFixed(1)} MB`);
