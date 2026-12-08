import vocabData from '../../data/ko/vocab.json';
import type { LangProgress, Level, Vocab } from '../../lib/types';
import { isLearned } from '../../lib/srs';
import { BASIC_JAMO, JAMO, JAMO_LEARNED_THRESHOLD } from './jamo';
import { KO_GRAMMAR } from '../../data/ko/grammar';
import { vocabCardId } from '../cardIds';

/** level 1 = NIKL grade A (≈TOPIK 1-2), 3 = grade B (≈TOPIK 3-4). */
export const KO_VOCAB = vocabData as Vocab[];

export function topikLevelsFor(level: Level): number[] {
  if (level === 'beginner') return [1];
  if (level === 'intermediate') return [1, 3];
  return [1, 3, 5];
}

export const koVocabFor = (level: Level) => KO_VOCAB.filter((v) => topikLevelsFor(level).includes(v.level));
export const koVocabCardId = (v: Vocab): string => vocabCardId(v);
export const koVocabById = new Map(KO_VOCAB.map((v) => [koVocabCardId(v), v]));

export const KO_GREETINGS: { w: string; m: string }[] = [
  { w: '안녕하세요', m: 'Hello (polite)' },
  { w: '안녕히 가세요', m: 'Goodbye (to someone who is leaving)' },
  { w: '안녕히 계세요', m: 'Goodbye (when you are leaving and they stay)' },
  { w: '감사합니다', m: 'Thank you (formal)' },
  { w: '고맙습니다', m: 'Thank you' },
  { w: '죄송합니다', m: "I'm sorry (formal)" },
  { w: '미안해요', m: "I'm sorry" },
  { w: '괜찮아요', m: "It's okay / I'm fine" },
  { w: '네', m: 'Yes' },
  { w: '아니요', m: 'No' },
  { w: '처음 뵙겠습니다', m: 'Nice to meet you (first meeting, formal)' },
  { w: '만나서 반갑습니다', m: 'Pleased to meet you' },
  { w: '잘 먹겠습니다', m: 'Said before eating' },
  { w: '잘 먹었습니다', m: 'Said after eating' },
  { w: '실례합니다', m: 'Excuse me' },
  { w: '주세요', m: 'Please give me…' },
];

export function koTotals(p: LangProgress) {
  const learnedJamo = (list: typeof JAMO) => list.filter((j) => (p.script[j.jamo]?.correct ?? 0) >= JAMO_LEARNED_THRESHOLD).length;
  const gradeA = KO_VOCAB.filter((v) => v.level === 1);
  return {
    basicJamo: learnedJamo(BASIC_JAMO),
    basicJamoTotal: BASIC_JAMO.length,
    extraJamo: learnedJamo(JAMO.filter((j) => j.group === 'double' || j.group === 'compound')),
    extraJamoTotal: JAMO.length - BASIC_JAMO.length,
    allJamo: learnedJamo(JAMO),
    words: KO_VOCAB.filter((v) => isLearned(p.cards[koVocabCardId(v)])).length,
    wordsA: gradeA.filter((v) => isLearned(p.cards[koVocabCardId(v)])).length,
    wordsATotal: gradeA.length,
    grammar: Object.keys(p.grammar).length,
    grammarTotal: KO_GRAMMAR.length,
  };
}
