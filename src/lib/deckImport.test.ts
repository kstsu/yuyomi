import { describe, expect, it } from 'vitest';
import { deckNameFromFile, htmlToText, parseCardText, previewFromPick, splitRows } from './deckImport';
import { DECK_LIMITS } from './customDecks';

const rowsOf = (text: string, sep: string): string[][] => {
  const rows: string[][] = [];
  splitRows(text, sep, (cells) => { rows.push(cells); });
  return rows;
};

describe('splitRows', () => {
  it('hands rows to the callback one at a time and stops when it returns false', () => {
    const seen: string[][] = [];
    splitRows('a\nb\nc\nd', ',', (cells, i) => { seen.push(cells); return i < 1; });
    expect(seen).toEqual([['a'], ['b']]);
  });
  it('handles quotes, doubled quotes, separators and line breaks inside quotes', () => {
    expect(rowsOf('a,"b,c","say ""hi"""\n"multi\nline",x', ',')).toEqual([['a', 'b,c', 'say "hi"'], ['multi\nline', 'x']]);
  });
  it('accepts \\r\\n and \\r line ends and keeps empty fields', () => {
    expect(rowsOf('a\tb\r\nc\t\rd', '\t')).toEqual([['a', 'b'], ['c', ''], ['d']]);
  });
  it('treats a quote in the middle of a field as text', () => {
    expect(rowsOf('5" screen,big', ',')).toEqual([['5" screen', 'big']]);
  });
});

describe('parseCardText', () => {
  it('reads front, back, reading and notes from a CSV', () => {
    const p = parseCardText('猫,cat,ねこ,a pet\n犬,dog\n', 'words.csv');
    expect(p.cards).toEqual([{ front: '猫', back: 'cat', reading: 'ねこ', notes: 'a pet' }, { front: '犬', back: 'dog' }]);
    expect(p).toMatchObject({ kind: 'text', total: 2, skipped: 0, truncated: false });
  });
  it('drops a BOM and a "front,back" header row', () => {
    expect(parseCardText('\ufeffFront,Back\n本,book', 'x.csv').cards).toEqual([{ front: '本', back: 'book' }]);
  });
  it('detects tabs and semicolons', () => {
    expect(parseCardText('本\tbook, volume', 'x.txt').cards).toEqual([{ front: '本', back: 'book, volume' }]);
    expect(parseCardText('本;book', 'x.csv').cards).toEqual([{ front: '本', back: 'book' }]);
    expect(parseCardText('本,book;volume', 'x.tsv').cards).toEqual([]);
  });
  it("follows Anki's plain text header lines", () => {
    const text = [
      '#separator:tab',
      '#html:true',
      '#guid column:1',
      '#notetype column:2',
      '#deck column:3',
      '#tags column:6',
      'Gx1\tBasic\tJapanese\t<b>水</b>\twater<br>[sound:mizu.mp3]\tnouns',
      '',
    ].join('\n');
    const p = parseCardText(text, 'Japanese.txt');
    expect(p.cards).toEqual([{ front: '水', back: 'water' }]);
  });
  it('keeps markup as text when the file does not say it is HTML', () => {
    expect(parseCardText('a <b> c,d', 'x.csv').cards[0].front).toBe('a <b> c');
  });
  it('counts rows without a front or back, and ignores blank lines', () => {
    const p = parseCardText('only front\n\n,only back\nok,fine\n   \n', 'x.csv');
    expect(p).toMatchObject({ total: 3, skipped: 2 });
    expect(p.cards).toHaveLength(1);
  });
  it('cuts long fields and counts them', () => {
    const p = parseCardText(`${'x'.repeat(DECK_LIMITS.front + 1)},b`, 'x.csv');
    expect(p.shortened).toBe(1);
    expect(p.cards[0].front).toHaveLength(DECK_LIMITS.front);
  });
  it('does not read on once the card limit is passed', () => {
    const lines = Array.from({ length: DECK_LIMITS.cards + 1 }, (_, i) => `w${i},m`).join('\n');
    const seen: number[] = [];
    splitRows(`${lines}\nafter,x\nmore,y`, ',', (_, i) => { seen.push(i); });
    expect(seen).toHaveLength(DECK_LIMITS.cards + 3);
    const p = parseCardText(`${lines}\nafter,x\nmore,y`, 'x.csv');
    expect(p.truncated).toBe(true);
    expect(p.total).toBe(DECK_LIMITS.cards + 1);
  });
  it('stops at the card limit', () => {
    const lines = Array.from({ length: DECK_LIMITS.cards + 3 }, (_, i) => `w${i},m`).join('\n');
    const p = parseCardText(lines, 'x.csv');
    expect(p.cards).toHaveLength(DECK_LIMITS.cards);
    expect(p.truncated).toBe(true);
  });
});

describe('htmlToText', () => {
  it('removes tags and turns breaks into lines', () => {
    expect(htmlToText('<div>one</div><div>two</div>three<br>four')).toBe('one\ntwo\nthree\nfour');
  });
  it('decodes entities once and never turns them back into markup', () => {
    expect(htmlToText('&lt;img src=x onerror=alert(1)&gt; &amp;lt; &#29483;&#x732B;')).toBe('<img src=x onerror=alert(1)> &lt; 猫猫');
    expect(htmlToText('a&#0;b&#xD800;c')).toBe('abc');
  });
  it('drops script, style and comments, and keeps a lone "<"', () => {
    expect(htmlToText('a<script>alert(1)</script>b<style>x{}</style>c<!-- d -->e')).toBe('abce');
    expect(htmlToText('1 < 2 and I <3 it')).toBe('1 < 2 and I <3 it');
  });
  it('stays fast on many unclosed tags', () => {
    const t0 = Date.now();
    htmlToText('<b'.repeat(200_000));
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe('previewFromPick (what Rust sends)', () => {
  it('takes an Anki result and checks every card again', () => {
    const p = previewFromPick({
      kind: 'anki', name: 'Core.apkg', totalNotes: 4, skipped: 1, shortened: 0, truncated: false, hasMedia: true, format: 'anki21',
      cards: [{ front: '水', back: 'water' }, { front: '', back: 'x' }, 'junk', { front: 'y'.repeat(999), back: 'long' }],
    });
    expect(p?.cards.map((c) => c.front.length)).toEqual([1, DECK_LIMITS.front]);
    expect(p).toMatchObject({ kind: 'anki', name: 'Core.apkg', total: 4, skipped: 3, shortened: 1, hasMedia: true });
  });
  it('parses a text file result', () => {
    expect(previewFromPick({ kind: 'text', name: 'a.csv', text: '本,book' })?.cards).toEqual([{ front: '本', back: 'book' }]);
  });
  it('refuses anything else', () => {
    expect(previewFromPick(null)).toBeNull();
    expect(previewFromPick({ kind: 'zip' })).toBeNull();
    expect(previewFromPick({ kind: 'anki', cards: 'x' })).toBeNull();
    expect(previewFromPick({ kind: 'text', text: 5 })).toBeNull();
  });
});

describe('deckNameFromFile', () => {
  it('names a deck after its file', () => {
    expect(deckNameFromFile('Core_2k.apkg')).toBe('Core 2k');
    expect(deckNameFromFile('.csv')).toBe('Imported cards');
  });
});
