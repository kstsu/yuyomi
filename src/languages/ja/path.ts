import type { PathStage } from '../types';
import { jaTotals } from './progress';

export const JA_PATH: PathStage[] = [
  {
    id: 'hiragana', title: '1. Hiragana (ひらがな)', page: 'ja-kana', cta: 'Open the kana trainer',
    why: 'Hiragana is the basic Japanese alphabet: 46 symbols, each one a sound. Every word can be written in hiragana, every textbook uses it, and it is how kanji readings are shown. Learn it first. It takes most people 1-2 weeks.',
    today: ['Learn one or two rows of the table (e.g. あいうえお, かきくけこ)', 'Watch the stroke animation and write each one 3 times', 'Do a 10-question quiz'],
    progress: (p) => ({ value: jaTotals(p).hiraganaBasic, max: 46 }),
  },
  {
    id: 'katakana', title: '2. Katakana (カタカナ)', page: 'ja-kana', cta: 'Switch the trainer to katakana',
    why: 'Katakana has the same sounds as hiragana but is used for foreign words (コーヒー coffee, テレビ TV) and names. You will see it everywhere, so learn it right after hiragana.',
    today: ['Learn one or two rows of katakana', 'Quiz yourself kana → romaji', 'Try reading loanwords in the vocabulary list'],
    progress: (p) => ({ value: jaTotals(p).katakanaBasic, max: 46 }),
  },
  {
    id: 'vocab', title: '3. Basic words & greetings', page: 'flashcards', cta: 'Learn greetings and basic words',
    why: 'With kana done, start building vocabulary with spaced-repetition flashcards. Start with greetings and the most common N5 words. Saying them aloud with the pronunciation checker trains your ear and mouth at the same time.',
    today: ['Learn the 14 greetings on the Vocabulary page', 'Do your daily flashcards (new + reviews)', 'Practice saying 3 words aloud'],
    progress: (p) => ({ value: Math.min(jaTotals(p).wordsN5, 150), max: 150 }),
  },
  {
    id: 'grammar', title: '4. Basic grammar (N5)', page: 'grammar', cta: 'Go to grammar lessons',
    why: 'Grammar turns words into sentences. N5 grammar covers particles (は, を, に, で), polite verbs (ます), adjectives and the て-form. That is enough for simple conversations. Do about one lesson a day alongside flashcards.',
    today: ['Read one grammar lesson and listen to the examples', 'Finish its quiz', 'Keep doing daily flashcards'],
    progress: (p) => ({ value: jaTotals(p).grammar, max: jaTotals(p).grammarTotal }),
  },
  {
    id: 'kanji5', title: '5. Kanji (N5)', page: 'ja-kanji', cta: 'Browse N5 kanji',
    why: 'Kanji are Chinese-origin characters that carry meaning. There are thousands, which is why we start them only after kana and some vocabulary: you already know many words they spell. N5 has about 80 basic kanji (numbers, days, people, directions).',
    today: ['Study 3-5 new kanji with stroke order', 'Add them to your flashcards', 'Notice them inside words you already know'],
    progress: (p) => ({ value: jaTotals(p).kanjiN5, max: jaTotals(p).kanjiN5Total }),
  },
  {
    id: 'n4', title: '6. N4 and beyond', page: 'settings', cta: 'Switch level to Intermediate',
    why: 'Once N5 feels comfortable, switch to Intermediate in Settings. Romaji is hidden (read kana directly), furigana stays on, and N4 vocabulary and kanji are added to your flashcards. Keep the daily habit; consistency beats intensity.',
    today: ['Switch your level to Intermediate', 'Keep up daily reviews', 'Practice listening with sentences'],
    progress: (_p, s) => ({ value: s.settings.level === 'beginner' ? 0 : 1, max: 1 }),
  },
];

