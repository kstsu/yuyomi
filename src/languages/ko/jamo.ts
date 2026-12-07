/** Hangul letters (jamo) for the trainer, with Revised Romanization and Korean letter names. */
export type JamoGroup = 'consonant' | 'vowel' | 'double' | 'compound';
export interface JamoEntry {
  jamo: string;
  /** Accepted romanizations; the first is shown. */
  rr: string[];
  name: string;
  group: JamoGroup;
  /** Example syllable used for audio (a lone letter is read by its name in TTS). */
  sound: string;
  note?: string;
}

export const JAMO: JamoEntry[] = [
  { jamo: 'ㄱ', rr: ['g', 'k'], name: '기역', group: 'consonant', sound: '가', note: 'g at the start of a word sounds close to k' },
  { jamo: 'ㄴ', rr: ['n'], name: '니은', group: 'consonant', sound: '나' },
  { jamo: 'ㄷ', rr: ['d', 't'], name: '디귿', group: 'consonant', sound: '다' },
  { jamo: 'ㄹ', rr: ['r', 'l'], name: '리을', group: 'consonant', sound: '라', note: 'r between vowels, l at the end of a syllable' },
  { jamo: 'ㅁ', rr: ['m'], name: '미음', group: 'consonant', sound: '마' },
  { jamo: 'ㅂ', rr: ['b', 'p'], name: '비읍', group: 'consonant', sound: '바' },
  { jamo: 'ㅅ', rr: ['s'], name: '시옷', group: 'consonant', sound: '사', note: 'sh before ㅣ (시 = shi)' },
  { jamo: 'ㅇ', rr: ['ng', '-', 'silent'], name: '이응', group: 'consonant', sound: '아', note: 'silent at the start of a syllable, ng at the end' },
  { jamo: 'ㅈ', rr: ['j'], name: '지읒', group: 'consonant', sound: '자' },
  { jamo: 'ㅊ', rr: ['ch'], name: '치읓', group: 'consonant', sound: '차' },
  { jamo: 'ㅋ', rr: ['k'], name: '키읔', group: 'consonant', sound: '카' },
  { jamo: 'ㅌ', rr: ['t'], name: '티읕', group: 'consonant', sound: '타' },
  { jamo: 'ㅍ', rr: ['p'], name: '피읖', group: 'consonant', sound: '파' },
  { jamo: 'ㅎ', rr: ['h'], name: '히읗', group: 'consonant', sound: '하' },
  { jamo: 'ㅏ', rr: ['a'], name: '아', group: 'vowel', sound: '아' },
  { jamo: 'ㅑ', rr: ['ya'], name: '야', group: 'vowel', sound: '야' },
  { jamo: 'ㅓ', rr: ['eo'], name: '어', group: 'vowel', sound: '어', note: 'like the o in "son"' },
  { jamo: 'ㅕ', rr: ['yeo'], name: '여', group: 'vowel', sound: '여' },
  { jamo: 'ㅗ', rr: ['o'], name: '오', group: 'vowel', sound: '오' },
  { jamo: 'ㅛ', rr: ['yo'], name: '요', group: 'vowel', sound: '요' },
  { jamo: 'ㅜ', rr: ['u'], name: '우', group: 'vowel', sound: '우' },
  { jamo: 'ㅠ', rr: ['yu'], name: '유', group: 'vowel', sound: '유' },
  { jamo: 'ㅡ', rr: ['eu'], name: '으', group: 'vowel', sound: '으', note: 'unrounded "u", lips spread' },
  { jamo: 'ㅣ', rr: ['i'], name: '이', group: 'vowel', sound: '이' },
  { jamo: 'ㄲ', rr: ['kk'], name: '쌍기역', group: 'double', sound: '까', note: 'tense: no puff of air' },
  { jamo: 'ㄸ', rr: ['tt'], name: '쌍디귿', group: 'double', sound: '따' },
  { jamo: 'ㅃ', rr: ['pp'], name: '쌍비읍', group: 'double', sound: '빠' },
  { jamo: 'ㅆ', rr: ['ss'], name: '쌍시옷', group: 'double', sound: '싸' },
  { jamo: 'ㅉ', rr: ['jj'], name: '쌍지읒', group: 'double', sound: '짜' },
  { jamo: 'ㅐ', rr: ['ae'], name: '애', group: 'compound', sound: '애' },
  { jamo: 'ㅒ', rr: ['yae'], name: '얘', group: 'compound', sound: '얘' },
  { jamo: 'ㅔ', rr: ['e'], name: '에', group: 'compound', sound: '에', note: 'ㅐ and ㅔ sound almost the same today' },
  { jamo: 'ㅖ', rr: ['ye'], name: '예', group: 'compound', sound: '예' },
  { jamo: 'ㅘ', rr: ['wa'], name: '와', group: 'compound', sound: '와' },
  { jamo: 'ㅙ', rr: ['wae'], name: '왜', group: 'compound', sound: '왜' },
  { jamo: 'ㅚ', rr: ['oe'], name: '외', group: 'compound', sound: '외', note: 'usually pronounced like "we"' },
  { jamo: 'ㅝ', rr: ['wo'], name: '워', group: 'compound', sound: '워' },
  { jamo: 'ㅞ', rr: ['we'], name: '웨', group: 'compound', sound: '웨' },
  { jamo: 'ㅟ', rr: ['wi'], name: '위', group: 'compound', sound: '위' },
  { jamo: 'ㅢ', rr: ['ui'], name: '의', group: 'compound', sound: '의' },
];

export const BASIC_JAMO = JAMO.filter((j) => j.group === 'consonant' || j.group === 'vowel');
export const JAMO_LEARNED_THRESHOLD = 3;

export function rrMatches(e: JamoEntry, answer: string): boolean {
  return e.rr.includes(answer.trim().toLowerCase());
}
