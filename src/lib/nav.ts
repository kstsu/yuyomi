import type { LangId } from './types';

/**
 * The vertical character rail (right edge of the window). Pages are grouped into a few sections; each section
 * is drawn as one large character, read top to bottom like vertical Japanese writing (tategaki). Sections with
 * more than one page show a quiet row of sub-page links above the content.
 */

export type SectionId = 'today' | 'study' | 'grammar' | 'listen' | 'speak' | 'notes' | 'record' | 'settings' | 'help' | 'about';

export interface RailPage { id: string; label: string }
export interface RailSection {
  id: SectionId;
  label: string;
  /** What the section holds, for the tooltip and the accessible description. */
  hint: string;
  pages: RailPage[];
  /** The character(s) drawn in the rail, per language. Empty for the small icon sections at the bottom. */
  glyph: Partial<Record<LangId, string>>;
  /** How the glyph is read, for the tooltip. */
  reading?: Partial<Record<LangId, string>>;
}

/** The writing-system pages a language adds (kana, kanji, hangul trainers) go into Study. */
export interface ModuleRef { id: string; label: string }

/**
 * Japanese glyphs are single kanji; Korean ones are short native words (two syllables each), stacked vertically.
 * 今 now, 学 learn, 文 sentence, 聞 listen, 話 speak, 記 write down, 暦 calendar.
 * 오늘 today, 공부 study, 문법 grammar, 듣기 listening, 발음 pronunciation, 노트 notes, 기록 record.
 */
export function railSections(modules: ModuleRef[]): RailSection[] {
  return [
    { id: 'today', label: 'Today', hint: 'Today and your learning path', pages: [{ id: 'dashboard', label: 'Today' }, { id: 'path', label: 'Learning path' }],
      glyph: { ja: '今', ko: '오늘' }, reading: { ja: 'ima, now', ko: 'oneul, today' } },
    { id: 'study', label: 'Study', hint: 'Flashcards, your decks, vocabulary, reading and writing systems',
      pages: [{ id: 'flashcards', label: 'Flashcards' }, { id: 'decks', label: 'Decks' }, { id: 'vocab', label: 'Vocabulary' }, { id: 'reading', label: 'Reading' }, ...modules.map((m) => ({ id: m.id, label: m.label }))],
      glyph: { ja: '学', ko: '공부' }, reading: { ja: 'manabu, learn', ko: 'gongbu, study' } },
    { id: 'grammar', label: 'Grammar', hint: 'Grammar lessons, quizzes and conjugation', pages: [{ id: 'grammar', label: 'Grammar' }, { id: 'conjugation', label: 'Conjugation' }],
      glyph: { ja: '文', ko: '문법' }, reading: { ja: 'bun, sentence', ko: 'munbeop, grammar' } },
    { id: 'listen', label: 'Listen', hint: 'Listening practice', pages: [{ id: 'listening', label: 'Listening' }],
      glyph: { ja: '聞', ko: '듣기' }, reading: { ja: 'kiku, listen', ko: 'deutgi, listening' } },
    { id: 'speak', label: 'Speak', hint: 'Pronunciation and shadowing practice', pages: [{ id: 'pronunciation', label: 'Pronunciation' }, { id: 'shadowing', label: 'Shadowing' }],
      glyph: { ja: '話', ko: '발음' }, reading: { ja: 'hanasu, speak', ko: 'bareum, pronunciation' } },
    { id: 'notes', label: 'Notes', hint: 'Daily journal and mistakes notebook', pages: [{ id: 'journal', label: 'Journal' }, { id: 'mistakes', label: 'Mistakes' }],
      glyph: { ja: '記', ko: '노트' }, reading: { ja: 'ki, write down', ko: 'noteu, notes' } },
    { id: 'record', label: 'Record', hint: 'Your study record, streak and year poster', pages: [{ id: 'activity', label: 'Record' }],
      glyph: { ja: '暦', ko: '기록' }, reading: { ja: 'koyomi, calendar', ko: 'girok, record' } },
    { id: 'settings', label: 'Settings', hint: 'Settings', pages: [{ id: 'settings', label: 'Settings' }], glyph: {} },
    { id: 'help', label: 'Help', hint: 'Help and keyboard shortcuts', pages: [{ id: 'help', label: 'Help' }], glyph: {} },
    { id: 'about', label: 'About', hint: 'About and credits', pages: [{ id: 'about', label: 'About' }], glyph: {} },
  ];
}

/** The seven character sections (the rest are the small icons at the bottom of the rail). */
export const MAIN_SECTIONS: readonly SectionId[] = ['today', 'study', 'grammar', 'listen', 'speak', 'notes', 'record'];

/** The section a page belongs to. Unknown pages fall back to Today. */
export function sectionOf(sections: RailSection[], page: string): RailSection {
  return sections.find((s) => s.pages.some((p) => p.id === page)) ?? sections[0];
}

/**
 * The page a rail click opens: the page last visited in that section, if it still exists, otherwise its first page.
 */
export function landingPage(section: RailSection, lastVisited: Partial<Record<SectionId, string>>): string {
  const last = lastVisited[section.id];
  return last && section.pages.some((p) => p.id === last) ? last : section.pages[0].id;
}

/**
 * A page id sent from outside the window (tray, notifications, quick review): one of `pages`, or null. Own keys
 * only, so names such as "constructor" never count as pages.
 */
export function navTarget(raw: unknown, pages: Readonly<Record<string, unknown>>): string | null {
  return typeof raw === 'string' && Object.hasOwn(pages, raw) ? raw : null;
}
