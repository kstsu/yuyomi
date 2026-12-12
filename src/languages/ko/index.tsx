import { lazy } from 'react';
import { ExternalLink } from '../../components/common';
import type { LanguageConfig, PathStage } from '../types';
import { KO_GRAMMAR } from '../../data/ko/grammar';
import { KO_GREETINGS, KO_VOCAB, koTotals, koVocabById, koVocabCardId, koVocabFor } from './content';
import { koreanUnits, normalizeKorean, pronounce, romanize } from './hangul';
import { JAMO } from './jamo';
const HangulTrainer = lazy(() => import('./hangul/HangulTrainer').then((m) => ({ default: m.HangulTrainer })));

const KO_PATH: PathStage[] = [
  {
    id: 'hangul', title: '1. Hangul: basic letters (한글)', page: 'ko-hangul', cta: 'Open the Hangul trainer',
    why: 'Hangul is a true alphabet, designed in the 15th century to be easy to learn: 14 basic consonants and 10 basic vowels, stacked into syllable blocks. Most people can read it within a few days. Everything else depends on it, so start here.',
    today: ['Learn 5-6 consonants and 5 vowels in the Letters tab', 'Build a few syllables (가, 나, 고, 누…)', 'Do a 10-question quiz'],
    progress: (p) => ({ value: koTotals(p).basicJamo, max: koTotals(p).basicJamoTotal }),
  },
  {
    id: 'hangul2', title: '2. Double consonants & compound vowels', page: 'ko-hangul', cta: 'Practice the remaining letters',
    why: 'Five tense consonants (ㄲ ㄸ ㅃ ㅆ ㅉ) and eleven compound vowels (ㅐ ㅔ ㅘ ㅝ…) complete the alphabet. They are combinations of letters you already know, plus final consonants (받침).',
    today: ['Learn the double consonants and compare ㄱ / ㅋ / ㄲ', 'Learn the compound vowels', 'Build syllables with a final consonant (한, 국, 말)'],
    progress: (p) => ({ value: koTotals(p).extraJamo, max: koTotals(p).extraJamoTotal }),
  },
  {
    id: 'vocab', title: '3. Greetings & basic words', page: 'flashcards', cta: 'Learn greetings and basic words',
    why: 'Now start your vocabulary with spaced-repetition flashcards: greetings first (안녕하세요, 감사합니다), then the most common beginner words. Say each word aloud with the pronunciation checker.',
    today: ['Learn the greetings on the Vocabulary page', 'Do your daily flashcards', 'Practice saying 3 words aloud'],
    progress: (p) => ({ value: Math.min(koTotals(p).wordsA, 150), max: 150 }),
  },
  {
    id: 'grammar', title: '4. Particles & verb endings', page: 'grammar', cta: 'Go to grammar lessons',
    why: 'Korean grammar is built from particles that mark a word\'s role (은/는 topic, 이/가 subject, 을/를 object) and endings attached to verbs (아요/어요 present, 았/었어요 past). Learn one lesson a day alongside flashcards.',
    today: ['Read one grammar lesson and listen to the examples', 'Finish its quiz', 'Keep doing daily flashcards'],
    progress: (p) => ({ value: koTotals(p).grammar, max: koTotals(p).grammarTotal }),
  },
  {
    id: 'topik1', title: '5. TOPIK I vocabulary', page: 'flashcards', cta: 'Study more beginner words',
    why: 'TOPIK I (levels 1-2) needs roughly 1,500-2,000 words. Keep adding beginner words every day and use the listening quiz to train your ear.',
    today: ['Daily flashcards', 'One listening round', 'Read the example sentences aloud'],
    progress: (p) => ({ value: koTotals(p).wordsA, max: Math.round(koTotals(p).wordsATotal * 0.9) }),
  },
  {
    id: 'next', title: '6. Intermediate (TOPIK 3-4)', page: 'settings', cta: 'Switch level to Intermediate',
    why: 'When beginner words feel comfortable, switch to Intermediate in Settings: romanization is hidden and grade B (≈TOPIK 3-4) vocabulary is added to your flashcards.',
    today: ['Switch your level to Intermediate', 'Keep up daily reviews'],
    progress: (_p, s) => ({ value: s.settings.level === 'beginner' ? 0 : 1, max: 1 }),
  },
];

export const korean: LanguageConfig = {
  id: 'ko',
  name: 'Korean',
  nativeName: '한국어',
  available: true,
  scripts: ['hangul'],
  examName: 'TOPIK',
  exams: [{ rank: 1, label: 'TOPIK 1-2' }, { rank: 3, label: 'TOPIK 3-4' }, { rank: 5, label: 'TOPIK 5-6' }],
  levels: [
    { id: 'beginner', label: 'Beginner (TOPIK I, level 1)', description: 'Romanization shown, beginner (grade A) words.', exams: [1], showRomanization: true, showReadingAid: true },
    { id: 'intermediate', label: 'Intermediate (TOPIK 2-4)', description: 'Romanization hidden. Adds grade B words.', exams: [1, 3], showRomanization: false, showReadingAid: true },
    { id: 'advanced', label: 'Advanced (TOPIK 5-6)', description: 'All content, no romanization. (Advanced word list not bundled yet.)', exams: [1, 3, 5], showRomanization: false, showReadingAid: false },
  ],
  ttsLocale: 'ko-KR',
  whisperLanguage: 'ko',
  romanizationLabel: 'Show romanization (Revised Romanization)',
  readingAidLabel: 'Show pronunciation hints',
  normalize: normalizeKorean,
  toUnits: koreanUnits,
  romanize,
  pronunciationHint: (w) => { const p = pronounce(w.replace(/[^가-힣 ]/g, '')); return p && p !== w ? p : null; },
  toNativeInput: (s) => s,
  vocab: KO_VOCAB,
  vocabFor: koVocabFor,
  vocabCardId: koVocabCardId,
  decks: [{ id: 'vocab', label: 'Vocabulary', cardIds: (l) => koVocabFor(l).map(koVocabCardId) }],
  cardView: (id) => {
    const v = koVocabById.get(id);
    if (!v) return null;
    return { front: v.w, word: v.w, reading: v.r, meaning: v.m, speak: v.w, example: v.ex && { text: v.ex.s, en: v.ex.en } };
  },
  grammar: KO_GRAMMAR,
  pronunciationPool: () => [
    ...KO_GREETINGS.map((g) => ({ text: g.w, reading: g.w, meaning: g.m })),
    ...JAMO.map((j) => ({ text: j.sound, reading: j.sound, meaning: `letter ${j.jamo} (${j.rr[0]})` })),
  ],
  path: KO_PATH,
  pathIntro: (
    <>
      New to Korean? <b>Start with Hangul, the alphabet.</b> It has 24 basic letters that combine into syllable blocks,
      and you can learn to read it in a few days. Then learn greetings and everyday words, then the particles and verb
      endings that hold sentences together, and work towards TOPIK I. Follow the steps in order; the highlighted one is where you are now.
    </>
  ),
  faq: [
    { q: 'Do I need to learn Hangul first?', a: 'Yes, and it is quick. Romanization is misleading for Korean sounds (ㅓ "eo", ㅡ "eu", the three-way ㄱ/ㅋ/ㄲ contrast), so the app hides it from Intermediate on. Spend your first few days on the Hangul trainer.' },
    { q: 'What is a syllable block and batchim?', a: 'Letters are grouped into blocks, one per syllable: 한 = ㅎ + ㅏ + ㄴ. The optional consonant at the bottom is the batchim (final consonant). Many grammar endings change depending on whether a word ends in a batchim (학생이에요 vs 의사예요).' },
    { q: 'Why does Korean sound different from how it is written?', a: 'Sound-change rules: a final consonant moves to the next syllable when it starts with ㅇ (한국어 → 한구거, liaison 연음), and stops become nasal before ㄴ/ㅁ (한국말 → 한궁말, 입니다 → 임니다). The pronunciation checker knows these rules, so correct speech is not marked wrong.' },
    { q: 'How reliable are the pronunciation hints?', a: 'They apply the main rules of standard pronunciation (표준 발음법) as a heuristic. The app does not know word boundaries or word origin, so it carries small exception lists (for example 등산로 → 등산노, 의견란 → 의견난, 신다 → 신따) and a few rare words can still differ from a dictionary. Treat the [bracketed] form as a guide, not a ruling.' },
    { q: 'Formal vs polite vs casual speech?', a: '합니다 style (formal polite) is used in news, speeches, customer service and first meetings. 해요 style (polite, 아요/어요) is the everyday polite style. Learn this first. 반말 (casual) is for close friends and children; avoid it with strangers and elders until invited.' },
    { q: 'Why are there two number systems?', a: 'Sino-Korean numbers (일, 이, 삼…) are for dates, money, minutes, phone numbers. Native Korean numbers (하나, 둘, 셋…) are for counting things, hours and age. So 3:30 is 세 시 삼십 분. See the Numbers grammar lesson.' },
    { q: 'What is TOPIK?', a: 'The Test of Proficiency in Korean: TOPIK I covers levels 1-2 (beginner), TOPIK II covers levels 3-6. This app ships beginner (grade A) and intermediate (grade B) word lists.' },
    { q: 'How do I type Korean?', a: 'You do not need a Korean keyboard. Answer fields have a built-in converter: type the Revised Romanization and it turns into Hangul as you type (hangeul → 한글). A consonant before a vowel starts the next syllable, so type an apostrophe to keep a final consonant: meog\'eoyo → 먹어요. "How to type Korean" under each field lists the rules. If you prefer the Windows Korean keyboard, choose it in Settings > Typing: Windows Settings → Time & language → Language & region → Add a language → 한국어, then switch with Win+Space and toggle Hangul/English with the Right Alt (한/영) key.' },
  ],
  modules: [{ id: 'ko-hangul', label: 'Hangul trainer', component: HangulTrainer }],
  stats: (p) => {
    const t = koTotals(p);
    return [['Hangul letters', `${t.allJamo}/${JAMO.length}`], ['Words', String(t.words)], ['Grammar', `${t.grammar}/${t.grammarTotal}`]];
  },
  progressFacts: (p) => {
    const t = koTotals(p);
    return {
      scripts: [
        { id: 'hangul-basic', title: `All ${t.basicJamoTotal} basic Hangul letters learned`, learned: t.basicJamo, total: t.basicJamoTotal },
        { id: 'hangul', title: 'All Hangul letters learned', learned: t.allJamo, total: JAMO.length },
      ],
      words: t.words,
      grammarDone: t.grammar,
    };
  },
  voiceHelp:
    'No Korean voice found. On Windows 11: Settings → Time & language → Language & region → Add a language → 한국어 (Korean). ' +
    'Make sure "Text-to-speech" is checked in the optional features, then restart the app.',
  credits: (
    <ul>
      <li><b>Korean vocabulary</b> (headwords, English glosses, example sentences) from <ExternalLink href="https://github.com/munhkuu/pzda">PZDA</ExternalLink> by Undarmaa Munkhtulkhuur (MIT).
        Headwords and grades from 국립국어원 「한국어 학습용 어휘 목록」 (2003), National Institute of Korean Language, used under the Korea Open Government License (공공누리) Type 1.
        Mapping grade A → TOPIK 1-2 and grade B → TOPIK 3-4 is an estimate.</li>
      <li>Hangul stroke diagrams, sound-change rules, romanization code and grammar lessons were written for this app.</li>
    </ul>
  ),
};
