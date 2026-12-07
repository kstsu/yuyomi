import { describe, it, expect } from 'vitest';
import { compose, decompose, toJamo, pronounce, romanize, normalizeKorean, koreanUnits } from './hangul';
import { scorePronunciation } from '../../lib/scoring';

const KO = { normalize: normalizeKorean, toUnits: koreanUnits };

describe('jamo decomposition', () => {
  it('decomposes and recomposes syllables', () => {
    expect(decompose('한')).toEqual({ l: 'ㅎ', v: 'ㅏ', t: 'ㄴ' });
    expect(decompose('가')).toEqual({ l: 'ㄱ', v: 'ㅏ', t: '' });
    expect(decompose('a')).toBeNull();
    expect(compose({ l: 'ㄷ', v: 'ㅏ', t: 'ㄺ' })).toBe('닭');
  });
  it('splits words into letters, splitting double finals', () => {
    expect(toJamo('한글')).toEqual(['ㅎ', 'ㅏ', 'ㄴ', 'ㄱ', 'ㅡ', 'ㄹ']);
    expect(toJamo('닭')).toEqual(['ㄷ', 'ㅏ', 'ㄹ', 'ㄱ']);
    expect(toJamo('아이', true)).toEqual(['ㅏ', 'ㅣ']);
  });
});

describe('sound-change rules', () => {
  const cases: [string, string][] = [
    ['한국어', '한구거'],        // liaison
    ['음악', '으막'],
    ['읽어요', '일거요'],        // double final liaison
    ['있어요', '이써요'],
    ['좋아요', '조아요'],        // ㅎ drop
    ['한국말', '한궁말'],        // nasal assimilation
    ['감사합니다', '감사함니다'],
    ['있는', '인는'],
    ['작년', '장년'],
    ['좋다', '조타'],            // aspiration
    ['축하', '추카'],
    ['같이', '가치'],            // palatalization
    ['신라', '실라'],            // liquid assimilation
    ['설날', '설랄'],
    ['심리', '심니'],
    ['국립', '궁닙'],
    ['학교', '학꾜'],            // tensification
    ['꽃', '꼳'],                // final neutralization
  ];
  it.each(cases)('%s → %s', (spelling, said) => expect(pronounce(spelling)).toBe(said));
});

describe('revised romanization', () => {
  it.each([
    ['안녕하세요', 'annyeonghaseyo'],
    ['감사합니다', 'gamsahamnida'],
    ['한국말', 'hangungmal'],
    ['학교', 'hakgyo'],
    ['서울', 'seoul'],
    ['설날', 'seollal'],
    ['김치', 'gimchi'],
  ])('%s → %s', (k, r) => expect(romanize(k)).toBe(r));
});

describe('korean pronunciation scoring', () => {
  it('scores the correct spelling 100', () => {
    expect(scorePronunciation(KO, '감사합니다', '감사합니다.').score).toBe(100);
  });
  it('does not penalize a phonetic transcript of correct speech', () => {
    expect(scorePronunciation(KO, '한국말', '한궁말').score).toBe(100);
    expect(scorePronunciation(KO, '읽어요', '일거요').score).toBe(100);
    expect(scorePronunciation(KO, '같이', '가치').score).toBe(100);
  });
  it('penalizes a wrong letter at jamo level', () => {
    const r = scorePronunciation(KO, '바다', '파다');
    expect(r.score).toBe(75);
    expect(r.diff[0]).toMatchObject({ text: 'ㅂ', status: 'wrong', heard: 'ㅍ' });
  });
  it('ignores spaces and punctuation', () => {
    expect(scorePronunciation(KO, '안녕하세요', '안녕 하세요!').score).toBe(100);
  });
});

describe('sound-change rules: known gaps (main rules, heuristic)', () => {
  const cases: [string, string][] = [
    ['굳히다', '구치다'],        // ㄷ + 히 palatalizes
    ['닫히다', '다치다'],
    ['넓히다', '널피다'],        // ㄼ + ㅎ
    ['읽히다', '일키다'],        // ㄺ + ㅎ
    ['앉히다', '안치다'],        // ㄵ + ㅎ
    ['몇 리'.replace(' ', ''), '면니'], // ㄷ-class + ㄹ → ㄴ, then nasalized
    ['의견란', '의견난'],        // Sino-Korean ㄴ + ㄹ exceptions
    ['생산량', '생산냥'],
    ['등산로', '등산노'],
    ['신라', '실라'],            // ...while the default stays ㄹㄹ
    ['한라산', '할라산'],
    ['밟다', '밥따'],            // 밟- before a consonant
    ['밟아', '발바'],            // ...but liaison before a vowel
    ['앉다', '안따'],            // stem-final ㄴ/ㅁ tensification
    ['신다', '신따'],
    ['앉습니다', '안씀니다'],
    ['감다', '감따'],
    ['신고', '신고'],            // a noun is not a stem
    ['안녕', '안녕'],
  ];
  it.each(cases)('%s → %s', (spelling, said) => expect(pronounce(spelling)).toBe(said));

  it('romanizes with the exceptions applied', () => {
    expect(romanize('등산로')).toBe('deungsanno');
    expect(romanize('넓히다')).toBe('neolpida');
  });
});
