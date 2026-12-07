import type { LangProgress } from '../../lib/types';
import { allKana } from './kana';
import { KANJI, VOCAB, kanjiCardId, vocabCardId } from './content';
import { isLearned } from '../../lib/srs';
import { GRAMMAR } from '../../data/ja/grammar';

export const KANA_LEARNED_THRESHOLD = 3;

export function kanaLearnedCount(p: LangProgress, script: 'hiragana' | 'katakana', basicOnly = false): number {
  return allKana(script).filter((k) => (!basicOnly || k.group === 'basic') && (p.script[k.kana]?.correct ?? 0) >= KANA_LEARNED_THRESHOLD).length;
}

export function jaTotals(p: LangProgress) {
  const vocabN5 = VOCAB.filter((v) => v.level === 5);
  const kanjiN5 = KANJI.filter((k) => k.level === 5);
  return {
    hiragana: kanaLearnedCount(p, 'hiragana'),
    katakana: kanaLearnedCount(p, 'katakana'),
    kanaTotal: allKana('hiragana').length,
    hiraganaBasic: kanaLearnedCount(p, 'hiragana', true),
    katakanaBasic: kanaLearnedCount(p, 'katakana', true),
    words: VOCAB.filter((v) => isLearned(p.cards[vocabCardId(v)])).length,
    wordsN5: vocabN5.filter((v) => isLearned(p.cards[vocabCardId(v)])).length,
    wordsN5Total: vocabN5.length,
    kanji: KANJI.filter((k) => isLearned(p.cards[kanjiCardId(k)])).length,
    kanjiN5: kanjiN5.filter((k) => isLearned(p.cards[kanjiCardId(k)])).length,
    kanjiN5Total: kanjiN5.length,
    grammar: Object.keys(p.grammar).length,
    grammarTotal: GRAMMAR.length,
  };
}

export function jaStats(p: LangProgress): [string, string][] {
  const t = jaTotals(p);
  return [
    ['Hiragana', `${t.hiragana}/${t.kanaTotal}`],
    ['Katakana', `${t.katakana}/${t.kanaTotal}`],
    ['Words', String(t.words)],
    ['Kanji', String(t.kanji)],
    ['Grammar', `${t.grammar}/${t.grammarTotal}`],
  ];
}
