/**
 * Turning an imported file into cards for the import preview.
 * - Text files (CSV/TSV, including Anki's "Notes in Plain Text" export) are parsed here: quotes, tabs, a BOM and
 *   Anki's "#" header lines (separator, html, and which columns hold the guid, note type, deck and tags).
 *   Columns are front, back, then optional reading and notes.
 * - Anki packages (.apkg) are parsed in Rust (src-tauri/src/anki.rs); their result is checked here again.
 * Everything ends up as plain text, cut to the card limits; nothing is ever shown as HTML.
 */
import { type CardInput, DECK_LIMITS, cleanText } from './customDecks';

export interface ImportPreview {
  /** The file name, for display. */
  name: string;
  kind: 'anki' | 'text';
  cards: CardInput[];
  /** Rows or notes read (cards plus skipped). A text file is read only up to the card limit. */
  total: number;
  /** Rows or notes without a front or a back. */
  skipped: number;
  /** Cards with a field cut to the length limit. */
  shortened: number;
  /** More cards than one import takes (DECK_LIMITS.cards); the rest were left out. */
  truncated: boolean;
  /** An Anki package with pictures or sound (not imported). */
  hasMedia: boolean;
}

// ---- HTML to text ------------------------------------------------------------------------------

const BLOCK_TAGS = new Set(['div', 'p', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol']);
const SKIP_TAGS = new Set(['script', 'style', 'head', 'title']);
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** One entity at `i` (a "&"): [text, length used]. Decoded once; control characters and bad code points vanish. */
function entityAt(s: string, i: number): [string, number] {
  const m = /^&(#[xX][0-9a-fA-F]{1,8}|#[0-9]{1,9}|[a-zA-Z]{2,8});/.exec(s.slice(i, i + 12));
  if (!m) return ['&', 1];
  const body = m[1];
  if (!body.startsWith('#')) {
    const named = NAMED[body.toLowerCase()];
    return named === undefined ? ['&', 1] : [named, m[0].length];
  }
  const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
  const ok = code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) && (code >= 0x20 || code === 0x0a || code === 0x09) && !(code >= 0x7f && code < 0xa0);
  return [ok ? String.fromCodePoint(code) : '', m[0].length];
}

/**
 * Anki HTML as plain text, in one linear pass (no regular expressions that could backtrack on large input):
 * tags removed (line breaks for <br> and block tags), script and style content dropped, entities decoded once,
 * [sound:...] references and spaces tidied.
 */
export function htmlToText(html: string): string {
  let out = '';
  let i = 0;
  const lower = html.toLowerCase();
  // Past this index there is no ">" at all (remembered so many unclosed "<" stay linear).
  let noCloseFrom = html.length;
  while (i < html.length) {
    const c = html[i];
    if (c === '&') { const [t, n] = entityAt(html, i); out += t; i += n; continue; }
    if (c !== '<') { out += c; i++; continue; }
    if (html.startsWith('<!--', i)) { const end = html.indexOf('-->', i + 4); i = end < 0 ? html.length : end + 3; continue; }
    const name = /^<\/?([a-zA-Z][a-zA-Z0-9]*)/.exec(html.slice(i, i + 20))?.[1]?.toLowerCase();
    const close = name && i < noCloseFrom ? html.indexOf('>', i) : -1;
    if (name && close < 0) noCloseFrom = Math.min(noCloseFrom, i);
    if (close < 0 || !name) { out += '<'; i++; continue; }
    const closing = html[i + 1] === '/';
    i = close + 1;
    if (!closing && SKIP_TAGS.has(name)) {
      const end = lower.indexOf(`</${name}`, i);
      i = end < 0 ? html.length : (html.indexOf('>', end) < 0 ? html.length : html.indexOf('>', end) + 1);
      continue;
    }
    if (name === 'br' || (BLOCK_TAGS.has(name) && !out.endsWith('\n'))) out += '\n';
  }
  return tidy(removeSoundTags(out));
}

function removeSoundTags(s: string): string {
  let out = '';
  let i = 0;
  for (;;) {
    const at = s.indexOf('[sound:', i);
    if (at < 0) return out + s.slice(i);
    out += s.slice(i, at);
    const end = s.indexOf(']', at);
    if (end < 0) return out;
    i = end + 1;
  }
}

/** Spaces collapsed within lines, lines trimmed, at most one empty line in a row. */
function tidy(s: string): string {
  const lines = s.split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim());
  const out: string[] = [];
  for (const l of lines) if (l || (out.length && out[out.length - 1])) out.push(l);
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join('\n');
}

// ---- CSV / TSV ---------------------------------------------------------------------------------

const SEPARATORS: Record<string, string> = { tab: '\t', comma: ',', semicolon: ';', space: ' ', pipe: '|', colon: ':' };
const HEADER_RE = /^#([a-z ]+):(.*)$/i;
/** Anki header lines naming columns that are not card fields. */
const META_COLUMNS = ['guid column', 'notetype column', 'deck column', 'tags column'];

interface Header { separator: string | null; html: boolean; skipColumns: Set<number> }

/** Reads Anki's "#key:value" lines at the top of the file. Returns them and where the data starts. */
function readHeader(text: string): { header: Header; start: number } {
  const header: Header = { separator: null, html: false, skipColumns: new Set() };
  let pos = 0;
  while (pos < text.length && text[pos] === '#') {
    const nl = text.indexOf('\n', pos);
    const line = text.slice(pos, nl < 0 ? text.length : nl).replace(/\r$/, '');
    const m = HEADER_RE.exec(line);
    if (!m) break;
    const key = m[1].trim().toLowerCase();
    const value = m[2].trim();
    if (key === 'separator') header.separator = SEPARATORS[value.toLowerCase()] ?? ([...value].length === 1 ? value : null);
    else if (key === 'html') header.html = value.toLowerCase() === 'true';
    else if (META_COLUMNS.includes(key)) {
      const n = Number(value);
      if (Number.isInteger(n) && n >= 1) header.skipColumns.add(n - 1);
    }
    pos = nl < 0 ? text.length : nl + 1;
  }
  return { header, start: pos };
}

/** Tab when the first data line has one; otherwise comma or semicolon, whichever appears more. */
function sniffSeparator(text: string, fileName: string): string {
  if (/\.tsv$/i.test(fileName)) return '\t';
  const nl = text.indexOf('\n');
  const line = nl < 0 ? text : text.slice(0, nl);
  if (line.includes('\t')) return '\t';
  const count = (ch: string) => line.split(ch).length - 1;
  return count(';') > count(',') ? ';' : ',';
}

/**
 * Splits delimited text into rows of fields: a field that starts with a double quote may hold separators and line
 * breaks, and "" inside it is one quote. Lines end with \n, \r\n or \r. One linear pass. Each row goes to
 * `onRow` (with its index) as soon as it is read, so no row is kept; `onRow` returns false to stop reading.
 */
export function splitRows(text: string, sep: string, onRow: (cells: string[], index: number) => boolean | void): void {
  let index = 0;
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let atFieldStart = true;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') { field += c; continue; }
      if (text[i + 1] === '"') { field += '"'; i++; continue; }
      quoted = false;
      continue;
    }
    if (c === '"' && atFieldStart) { quoted = true; atFieldStart = false; continue; }
    if (c === sep) { row.push(field); field = ''; atFieldStart = true; continue; }
    if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (onRow(row, index++) === false) return;
      row = []; field = ''; atFieldStart = true;
      continue;
    }
    field += c;
    atFieldStart = false;
  }
  if (field || row.length || quoted) { row.push(field); onRow(row, index); }
}

const isHeaderRow = (cells: string[]) => cells[0]?.trim().toLowerCase() === 'front' && cells[1]?.trim().toLowerCase() === 'back';

/** Cards from a CSV/TSV text file. Columns: front, back, then optional reading and notes. */
export function parseCardText(raw: string, name: string): ImportPreview {
  const text = raw.startsWith('\ufeff') ? raw.slice(1) : raw;
  const { header, start } = readHeader(text);
  const body = text.slice(start);
  const sep = header.separator ?? sniffSeparator(body, name);
  const preview: ImportPreview = { name, kind: 'text', cards: [], total: 0, skipped: 0, shortened: 0, truncated: false, hasMedia: false };
  splitRows(body, sep, (cells, i) => {
    const fields = cells.filter((_, col) => !header.skipColumns.has(col));
    if (fields.every((f) => !f.trim())) return;
    if (i === 0 && isHeaderRow(fields)) return;
    preview.total++;
    const plain = header.html ? fields.map(htmlToText) : fields;
    addCard(preview, { front: plain[0] ?? '', back: plain[1] ?? '', reading: plain[2] ?? '', notes: plain[3] ?? '' });
    return !preview.truncated;
  });
  return preview;
}

function addCard(preview: ImportPreview, input: CardInput): void {
  const front = cleanText(input.front, DECK_LIMITS.front);
  const back = cleanText(input.back, DECK_LIMITS.back);
  if (!front.text || !back.text) { preview.skipped++; return; }
  if (preview.cards.length >= DECK_LIMITS.cards) { preview.truncated = true; return; }
  const reading = cleanText(input.reading, DECK_LIMITS.reading);
  const notes = cleanText(input.notes, DECK_LIMITS.notes);
  if (front.cut || back.cut || reading.cut || notes.cut) preview.shortened++;
  const card: CardInput = { front: front.text, back: back.text };
  if (reading.text) card.reading = reading.text;
  if (notes.text) card.notes = notes.text;
  preview.cards.push(card);
}

// ---- what Rust sends back ----------------------------------------------------------------------

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
const fileName = (v: unknown): string => (typeof v === 'string' ? cleanText(v, 80).text : '') || 'the file';

/**
 * The result of the deck_import_pick command, checked (another process sent it): an Anki preview, or the text of
 * a text file parsed here. Null when the shape is wrong.
 */
export function previewFromPick(raw: unknown): ImportPreview | null {
  if (!isRecord(raw)) return null;
  const name = fileName(raw.name);
  if (raw.kind === 'text') return typeof raw.text === 'string' ? parseCardText(raw.text, name) : null;
  if (raw.kind !== 'anki' || !Array.isArray(raw.cards)) return null;
  const preview: ImportPreview = {
    name, kind: 'anki', cards: [], total: count(raw.totalNotes), skipped: count(raw.skipped), shortened: count(raw.shortened),
    truncated: raw.truncated === true, hasMedia: raw.hasMedia === true,
  };
  for (const c of raw.cards) {
    if (!isRecord(c)) { preview.skipped++; continue; }
    addCard(preview, { front: typeof c.front === 'string' ? c.front : '', back: typeof c.back === 'string' ? c.back : '' });
  }
  return preview;
}

/** A deck name from a file name: "Core 2k.apkg" becomes "Core 2k". */
export function deckNameFromFile(name: string): string {
  const base = name.replace(/\.(apkg|csv|tsv|txt)$/i, '').replace(/[_]+/g, ' ').trim();
  return cleanText(base, DECK_LIMITS.name).text || 'Imported cards';
}
