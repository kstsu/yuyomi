import { describe, expect, it } from 'vitest';
import { anchorFor } from './anchor';
import { emptyDay, emptyProgress } from '../../lib/defaults';
import type { CardView } from '../../languages/types';
import type { StoredCard, Vocab } from '../../lib/types';

const view = (word: string, reading: string, meaning: string): CardView => ({ front: word, word, reading, meaning, speak: reading });
const VIEWS: Record<string, CardView> = { 'v:1': view('水', 'みず', 'water'), 'v:2': view('山', 'やま', 'mountain'), 'k:火': view('火', 'ひ', 'fire') };
const VOCAB: Vocab[] = [{ id: '3', w: '先生', r: 'せんせい', m: 'teacher', level: 5 }];
const lang = { id: 'ja' as const, cardView: (id: string) => VIEWS[id] ?? null, vocab: VOCAB };
const card = (last: string): StoredCard => ({ due: last, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, reps: 1, lapses: 0, state: 2, last_review: last });
const NOW = new Date(2026, 11, 8, 12);

describe('Today anchor', () => {
  it('starts with the first character before any study', () => {
    expect(anchorFor(lang, emptyProgress(), NOW)).toMatchObject({ text: 'あ', caption: 'Your first character' });
  });

  it('shows the card reviewed most recently', () => {
    const p = emptyProgress();
    p.cards['v:1'] = card('2026-12-01T10:00:00Z');
    p.cards['v:2'] = card('2026-12-05T10:00:00Z');
    expect(anchorFor(lang, p, NOW)).toEqual({ text: '山', reading: 'やま', meaning: 'mountain', caption: 'Reviewed most recently' });
  });

  it('prefers the latest thing learned today, described from the word or kanji list', () => {
    const p = emptyProgress();
    p.cards['v:2'] = card('2026-12-05T10:00:00Z');
    p.activity['2026-12-08'] = { ...emptyDay(), learned: ['山', '先生'] };
    expect(anchorFor(lang, p, NOW)).toEqual({ text: '先生', reading: 'せんせい', meaning: 'teacher', caption: 'Learned today' });
    p.activity['2026-12-08'] = { ...emptyDay(), learned: ['火'] };
    expect(anchorFor(lang, p, NOW)).toMatchObject({ text: '火', meaning: 'fire' });
  });
});
