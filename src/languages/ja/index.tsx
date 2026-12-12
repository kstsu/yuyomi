import { lazy, Suspense } from 'react';
import { ExternalLink } from '../../components/common';
import { toHiragana, toRomaji } from 'wanakana';
import type { LanguageConfig } from '../types';
import { GRAMMAR } from '../../data/ja/grammar';
import { GREETINGS, KANJI, VOCAB, kanjiById, kanjiCardId, kanjiFor, kanjiSpeakReading, vocabById, vocabCardId, vocabFor } from './content';
import { normalizeKana, toMorae } from './normalize';
import { JA_PATH } from './path';
import { jaStats, jaTotals } from './progress';
import { allKana } from './kana';
import { alignReading, readTranscript, wordReadingPairs, type ReadingPair } from './readings';

// The trainers pull in the stroke-order data (about 200 kB of paths), so they load when first opened.
const KanaTrainer = lazy(() => import('./kana/KanaTrainer').then((m) => ({ default: m.KanaTrainer })));
const KanjiPage = lazy(() => import('./kanji/KanjiPage').then((m) => ({ default: m.KanjiPage })));
const KanjiCardExtra = lazy(() => import('./kanji/KanjiPage').then((m) => ({ default: m.KanjiCardExtra })));

/** Kanji forms of the vocabulary and their readings, built the first time a transcript needs them. */
let vocabPairs: ReadingPair[] | null = null;
const getVocabPairs = () => (vocabPairs ??= VOCAB.flatMap((v) => wordReadingPairs(v.w, v.r)));

export const japanese: LanguageConfig = {
  id: 'ja',
  name: 'Japanese',
  nativeName: '日本語',
  available: true,
  scripts: ['hiragana', 'katakana', 'kanji'],
  examName: 'JLPT',
  exams: [5, 4, 3, 2, 1].map((n) => ({ rank: n, label: `N${n}` })),
  levels: [
    { id: 'beginner', label: 'Beginner (N5)', description: 'Romaji shown, N5 words and kanji.', exams: [5], showRomanization: true, showReadingAid: true },
    { id: 'intermediate', label: 'Intermediate (N4-N3)', description: 'Romaji hidden, furigana on. Adds N4 content.', exams: [5, 4, 3], showRomanization: false, showReadingAid: true },
    { id: 'advanced', label: 'Advanced (N2-N1)', description: 'Furigana toggleable; all content.', exams: [5, 4, 3, 2, 1], showRomanization: false, showReadingAid: false },
  ],
  ttsLocale: 'ja-JP',
  whisperLanguage: 'ja',
  romanizationLabel: 'Show romaji',
  readingAidLabel: 'Show furigana (kana above kanji)',
  normalize: normalizeKana,
  toUnits: toMorae,
  romanize: (r) => toRomaji(r),
  toNativeInput: (s) => toHiragana(s, { passRomaji: false }),
  readTranscript: (transcript, target) => readTranscript(transcript, alignReading(target.text, target.reading), getVocabPairs()),
  vocab: VOCAB,
  vocabFor,
  vocabCardId,
  decks: [
    { id: 'vocab', label: 'Vocabulary', cardIds: (l) => vocabFor(l).map(vocabCardId) },
    { id: 'kanji', label: 'Kanji', cardIds: (l) => kanjiFor(l).map(kanjiCardId) },
  ],
  cardView: (id) => {
    const v = vocabById.get(id);
    if (v) return { front: v.w, word: v.w, reading: v.r, meaning: v.m, speak: v.r, speakKey: v.w, pitchId: v.id, example: v.ex && { text: v.ex.s, reading: v.ex.r, en: v.ex.en } };
    const k = kanjiById.get(id);
    if (k) return { front: k.k, frontLarge: true, word: k.k, reading: kanjiSpeakReading(k), meaning: k.meanings.join(', '), speak: kanjiSpeakReading(k), speakKey: kanjiSpeakReading(k), extra: <Suspense fallback={null}><KanjiCardExtra k={k} /></Suspense> };
    return null;
  },
  grammar: GRAMMAR,
  pronunciationPool: () => [
    ...GREETINGS.map((g) => ({ text: g.w, reading: g.r, meaning: g.m })),
    ...allKana('hiragana').map((k) => ({ text: k.kana, reading: k.kana, meaning: k.romaji })),
  ],
  path: JA_PATH,
  pathIntro: (
    <>
      New to Japanese? <b>Start with hiragana, not kanji.</b> Japanese uses three writing systems: hiragana (sounds),
      katakana (sounds, for foreign words) and kanji (meaning). Kana is small and lets you read everything else, so it
      comes first. Follow the steps in order; the highlighted one is where you are now.
    </>
  ),
  faq: [
    { q: 'Should I start with hiragana or kanji?', a: 'Hiragana. It is 46 sound symbols you can learn in 1-2 weeks, and everything else (katakana, kanji readings, dictionaries, textbooks) is built on it. Kanji come later, once you know some words they spell.' },
    { q: 'What are kana, kanji and romaji?', a: 'Kana are the two phonetic alphabets: hiragana (native words, grammar endings) and katakana (foreign loanwords, emphasis). Kanji are Chinese-origin characters that carry meaning (日 = sun/day). Romaji is Japanese written in the Latin alphabet. It is handy at the very start, but drop it as soon as you can read kana.' },
    { q: 'What is the line over some words?', a: 'It is the pitch accent. Japanese words rise and fall in pitch. The line sits over the high sounds, and the small drop at its end shows where the voice steps down. A word with no drop stays high until the next word, which is called flat (heiban). Turn it off in Settings.' },
    { q: 'What is furigana?', a: 'Small kana printed above kanji to show how they are read: 日本(にほん). It is on by default up to Intermediate.' },
    { q: 'What are JLPT levels?', a: 'The Japanese-Language Proficiency Test has five levels from N5 (easiest) to N1. This app ships N5 and N4 vocabulary and kanji.' },
    { q: 'Why does は sound like "wa"?', a: 'When は is the topic particle it is pronounced "wa"; へ as a direction particle is "e"; を is "o". Everywhere else they keep their normal sounds.' },
  ],
  modules: [
    { id: 'ja-kana', label: 'Kana trainer', component: KanaTrainer },
    { id: 'ja-kanji', label: 'Kanji', component: KanjiPage },
  ],
  stats: jaStats,
  progressFacts: (p) => {
    const t = jaTotals(p);
    return {
      scripts: [
        { id: 'hiragana', title: 'All 46 hiragana learned', learned: t.hiraganaBasic, total: 46 },
        { id: 'katakana', title: 'All 46 katakana learned', learned: t.katakanaBasic, total: 46 },
      ],
      words: t.words,
      grammarDone: t.grammar,
    };
  },
  kanji: KANJI,
  voiceHelp:
    'No Japanese voice found. On Windows 11: Settings → Time & language → Language & region → Add a language → 日本語 (Japanese). ' +
    'In the optional features make sure "Text-to-speech" is checked, then restart the app.',
  credits: (
    <ul>
      <li><b>KanjiVG</b> stroke-order data © Ulrich Apel and contributors, <ExternalLink href="https://kanjivg.tagaini.net">kanjivg.tagaini.net</ExternalLink>, licensed CC BY-SA 3.0.</li>
      <li><b>KANJIDIC2</b> (meanings, readings) © Electronic Dictionary Research and Development Group, CC BY-SA 4.0, via <ExternalLink href="https://github.com/davidluzgouveia/kanji-data">davidluzgouveia/kanji-data</ExternalLink> (MIT). JLPT levels from Jonathan Waller's lists (tanos.co.uk, CC BY).</li>
      <li><b>JLPT N5/N4 vocabulary</b> from <ExternalLink href="https://github.com/jamsinclair/open-anki-jlpt-decks">open-anki-jlpt-decks</ExternalLink> (MIT), based on Jonathan Waller's JLPT lists (CC BY) with JMdict glosses (EDRDG, CC BY-SA 4.0).</li>
      <li>Grammar lessons and example sentences were written for this app.</li>
    </ul>
  ),
};
