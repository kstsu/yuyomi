import { describe, expect, it } from 'vitest';
import { cleanReading, describePitch, kindOf, pitchPattern, splitMorae } from './pitch';
import { parsePitchMap } from './pitchData';
import pitch from '../../data/ja/pitch.json';
import vocab from '../../data/ja/vocab.json';

describe('splitMorae', () => {
  it.each([
    ['がっこう', ['が', 'っ', 'こ', 'う']],
    ['きょう', ['きょ', 'う']],
    ['ほんや', ['ほ', 'ん', 'や']],
    ['コーヒー', ['コ', 'ー', 'ヒ', 'ー']],
    ['ファイル', ['ファ', 'イ', 'ル']],
    ['ちゃ', ['ちゃ']],
  ])('%s', (r, morae) => expect(splitMorae(r)).toEqual(morae));
});

describe('cleanReading', () => {
  it('drops notes and spaces, and rejects non-kana', () => {
    expect(cleanReading('けっこん (する)')).toBe('けっこん');
    expect(cleanReading('(〜を) とお')).toBe('とお');
    expect(cleanReading('いく; ゆく')).toBe('いく');
    expect(cleanReading('abc')).toBeNull();
    expect(cleanReading('')).toBeNull();
  });
});

describe('pitchPattern', () => {
  it('heiban: low then high, never drops', () => {
    expect(pitchPattern('さくら', 0)).toMatchObject({ high: [false, true, true], kind: 'heiban' });
  });
  it('atamadaka: high on the first mora only', () => {
    expect(pitchPattern('いのち', 1)).toMatchObject({ high: [true, false, false], kind: 'atamadaka' });
  });
  it('nakadaka: high up to the kernel', () => {
    expect(pitchPattern('たまご', 2)).toMatchObject({ high: [false, true, false], kind: 'nakadaka' });
    expect(pitchPattern('せんせい', 3)).toMatchObject({ high: [false, true, true, false], kind: 'nakadaka' });
  });
  it('odaka: high to the end (the drop follows the word)', () => {
    expect(pitchPattern('はな', 2)).toMatchObject({ high: [false, true], kind: 'odaka' });
  });
  it('counts っ and ん as morae', () => {
    expect(pitchPattern('がっこう', 0)?.high).toEqual([false, true, true, true]);
  });
  it('a one-mora word with kernel 1 is atamadaka', () => {
    expect(pitchPattern('ひ', 1)).toMatchObject({ high: [true], kind: 'atamadaka' });
    expect(kindOf(1, 1)).toBe('atamadaka');
  });
  it('rejects a kernel past the last mora or a bad value', () => {
    expect(pitchPattern('はな', 3)).toBeNull();
    expect(pitchPattern('はな', -1)).toBeNull();
    expect(pitchPattern('はな', 1.5)).toBeNull();
  });
});

describe('describePitch', () => {
  it('gives a text alternative', () => {
    expect(describePitch(pitchPattern('いのち', 1)!)).toBe('Pitch: high on the first mora, then low (atamadaka)');
    expect(describePitch(pitchPattern('さくら', 0)!, [])).toContain('heiban');
    expect(describePitch(pitchPattern('たまご', 2)!, [0])).toContain('Also');
  });
});

describe('pitch.json', () => {
  const byId = new Map((vocab as { id: string; w: string; r: string }[]).map((v) => [v.id, v]));
  it('only holds known vocabulary ids with valid kernels that fit the reading', () => {
    const entries = Object.entries(pitch as Record<string, number[]>);
    expect(entries.length).toBeGreaterThan(900);
    for (const [id, kernels] of entries) {
      const v = byId.get(id);
      expect(v, id).toBeDefined();
      expect(kernels.length).toBeGreaterThan(0);
      for (const k of kernels) expect(pitchPattern(v!.r, k), `${id} ${v!.w} ${k}`).not.toBeNull();
    }
  });
  it('matches known UniDic values', () => {
    const find = (w: string, r: string) => byId.get([...byId.values()].find((v) => v.w === w && v.r === r)!.id)!.id;
    const get = (w: string, r: string) => (pitch as Record<string, number[]>)[find(w, r)];
    expect(get('学校', 'がっこう')).toEqual([0]);
    expect(get('先生', 'せんせい')).toEqual([3]);
    expect(get('雨', 'あめ')).toEqual([1]);
    expect(get('猫', 'ねこ')).toEqual([1]);
    expect(get('食べる', 'たべる')).toEqual([2]);
    expect(get('大きい', 'おおきい')).toEqual([3]);
  });
  it('is small', () => expect(JSON.stringify(pitch).length).toBeLessThan(40_000));
});

describe('parsePitchMap', () => {
  it('keeps valid entries and drops damaged ones', () => {
    const m = parsePitchMap({ a: [0], b: [], c: ['x'], d: [-1], e: [1, 0], f: 3 });
    expect(Object.keys(m).sort()).toEqual(['a', 'e']);
  });
  it('survives non-objects', () => {
    expect(Object.keys(parsePitchMap(null))).toEqual([]);
    expect(Object.keys(parsePitchMap([1]))).toEqual([]);
  });
});
