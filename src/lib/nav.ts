import type { LangId } from './types';

/**
 * The menu. Pages are grouped into a few areas, each written as one Japanese or Korean word (or in English, see
 * Settings > Appearance). An area with several pages lists them beside it.
 */

export type SectionId = 'today' | 'study' | 'grammar' | 'listen' | 'speak' | 'notes' | 'record' | 'more';

/** `unlisted` pages belong to an area but are opened from another page, not from the menu. */
export interface MenuPage { id: string; label: string; unlisted?: true }
export interface MenuSection {
  id: SectionId;
  label: string;
  pages: MenuPage[];
  /** The character(s) shown in the menu, per language. Empty for More, which is always in English. */
  glyph: Partial<Record<LangId, string>>;
  /** How the glyph is read, shown beside its English name. */
  reading?: Partial<Record<LangId, string>>;
}

/** The writing-system pages a language adds (kana, kanji, hangul trainers) go into Study. */
export interface ModuleRef { id: string; label: string }

/**
 * Japanese glyphs are single kanji; Korean ones are short native words of two syllables.
 * 今 now, 学 learn, 文 sentence, 聞 listen, 話 speak, 記 write down, 暦 calendar.
 * 오늘 today, 공부 study, 문법 grammar, 듣기 listening, 발음 pronunciation, 노트 notes, 기록 record.
 */
export function menuSections(modules: ModuleRef[]): MenuSection[] {
  return [
    { id: 'today', label: 'Today', pages: [{ id: 'dashboard', label: 'Today' }, { id: 'path', label: 'Learning path', unlisted: true }],
      glyph: { ja: '今', ko: '오늘' }, reading: { ja: 'ima', ko: 'oneul' } },
    { id: 'study', label: 'Study',
      pages: [{ id: 'flashcards', label: 'Flashcards' }, { id: 'decks', label: 'Decks' }, { id: 'vocab', label: 'Vocabulary' }, { id: 'reading', label: 'Reading' }, ...modules.map((m) => ({ id: m.id, label: m.label }))],
      glyph: { ja: '学', ko: '공부' }, reading: { ja: 'manabu', ko: 'gongbu' } },
    { id: 'grammar', label: 'Grammar', pages: [{ id: 'grammar', label: 'Lessons' }, { id: 'conjugation', label: 'Conjugation' }],
      glyph: { ja: '文', ko: '문법' }, reading: { ja: 'bun', ko: 'munbeop' } },
    { id: 'listen', label: 'Listen', pages: [{ id: 'listening', label: 'Listening' }],
      glyph: { ja: '聞', ko: '듣기' }, reading: { ja: 'kiku', ko: 'deutgi' } },
    { id: 'speak', label: 'Speak', pages: [{ id: 'pronunciation', label: 'Pronunciation' }, { id: 'shadowing', label: 'Shadowing' }],
      glyph: { ja: '話', ko: '발음' }, reading: { ja: 'hanasu', ko: 'bareum' } },
    { id: 'notes', label: 'Notes', pages: [{ id: 'journal', label: 'Journal' }, { id: 'mistakes', label: 'Mistakes' }],
      glyph: { ja: '記', ko: '노트' }, reading: { ja: 'ki', ko: 'noteu' } },
    { id: 'record', label: 'Record', pages: [{ id: 'activity', label: 'Record' }],
      glyph: { ja: '暦', ko: '기록' }, reading: { ja: 'koyomi', ko: 'girok' } },
    { id: 'more', label: 'More', pages: [{ id: 'settings', label: 'Settings' }, { id: 'help', label: 'Help' }, { id: 'about', label: 'About' }], glyph: {} },
  ];
}

/** The areas Ctrl+1 to Ctrl+7 open, in menu order. */
export const SHORTCUT_SECTIONS: readonly SectionId[] = ['today', 'study', 'grammar', 'listen', 'speak', 'notes', 'record'];

/** The area a page belongs to. Unknown pages fall back to Today. */
export function sectionOf(sections: MenuSection[], page: string): MenuSection {
  return sections.find((s) => s.pages.some((p) => p.id === page)) ?? sections[0];
}

/** The page's name for the toolbar. Study now is opened from Today and the tray, so the menu does not list it. */
export function pageTitle(section: MenuSection, page: string): string {
  if (page === 'study-now') return 'Study now';
  return section.pages.find((p) => p.id === page)?.label ?? section.label;
}

/**
 * The page an area's shortcut opens: the page last visited there, if it still exists, otherwise its first page.
 */
export function landingPage(section: MenuSection, lastVisited: Partial<Record<SectionId, string>>): string {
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
