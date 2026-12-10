import { describe, expect, it } from 'vitest';
import { romanToHangul } from './romanInput';

describe('romanToHangul', () => {
  it.each([
    ['hangeul', '한글'],
    ['hanguk', '한국'],
    ['annyeonghaseyo', '안녕하세요'],
    ['gamsahabnida', '감사합니다'],
    ['saranghae', '사랑해'],
    ['chingu', '친구'],
    ['hakgyo', '학교'],
    ['akka', '아까'],
    ['oppa', '오빠'],
    ['ttokbokki', '똑보끼'],
    ['jjigae', '찌개'],
    ['gwaja', '과자'],
    ['dwae', '돼'],
    ['hwaiting', '화이팅'],
    ['uisa', '의사'],
    ['oegugeo', '외구거'],
    ['yeoreum', '여름'],
    ['mollayo', '몰라요'],
    ['seoul', '서울'],
    ['bap', '밥'],
    ['geot', '것'],
    ['kkeuth', '끝'],
    ['ilg', '읽'],
    ['eobs', '없'],
  ])('%s → %s', (rr, hangul) => {
    expect(romanToHangul(rr)).toBe(hangul);
  });

  it('moves a final consonant to the next syllable when a vowel follows', () => {
    expect(romanToHangul('meog')).toBe('먹');
    expect(romanToHangul('meogeo')).toBe('머거');
  });

  it('keeps a final consonant before a syllable break', () => {
    expect(romanToHangul("meog'eoyo")).toBe('먹어요');
    expect(romanToHangul('yeong-eo')).toBe('영어');
    expect(romanToHangul("iss'eoyo")).toBe('있어요');
    expect(romanToHangul("eobs'eoyo")).toBe('없어요');
    expect(romanToHangul("gath'ayo")).toBe('같아요');
  });

  it('reads ng before a vowel as two syllables, as in hangeul', () => {
    expect(romanToHangul('gangaji')).toBe('간가지');
    expect(romanToHangul("gang'aji")).toBe('강아지');
    expect(romanToHangul('gonggi')).toBe('공기');
  });

  it('shows consonants without a vowel as single letters', () => {
    expect(romanToHangul('h')).toBe('ㅎ');
    expect(romanToHangul('kk')).toBe('ㄲ');
    expect(romanToHangul('hakg')).toBe('학ㄱ');
  });

  it('leaves letters it cannot read as typed', () => {
    expect(romanToHangul('c')).toBe('c');
    expect(romanToHangul('y')).toBe('y');
    expect(romanToHangul('ha y')).toBe('하 y');
  });

  it('ignores case and keeps spaces, digits and punctuation', () => {
    expect(romanToHangul('HANGEUL')).toBe('한글');
    expect(romanToHangul('na neun 3 sal.')).toBe('나 는 3 살.');
  });

  it('builds the same syllable with the Unicode formula', () => {
    // 0xAC00 + (initial × 21 + medial) × 28 + final; 한 = ㅎ(18) ㅏ(0) ㄴ(4).
    expect(romanToHangul('han').codePointAt(0)).toBe(0xac00 + (18 * 21 + 0) * 28 + 4);
  });

  it('is empty for empty input', () => {
    expect(romanToHangul('')).toBe('');
    expect(romanToHangul("'")).toBe('');
  });
});
