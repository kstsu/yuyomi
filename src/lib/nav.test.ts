import { describe, expect, it } from 'vitest';
import { MAIN_SECTIONS, landingPage, navTarget, railSections, sectionOf } from './nav';

const JA = railSections([{ id: 'ja-kana', label: 'Kana trainer' }, { id: 'ja-kanji', label: 'Kanji' }]);
const KO = railSections([{ id: 'ko-hangul', label: 'Hangul trainer' }]);
const PAGES = ['dashboard', 'path', 'flashcards', 'decks', 'vocab', 'reading', 'grammar', 'conjugation', 'listening', 'pronunciation', 'shadowing', 'journal', 'mistakes', 'activity', 'settings', 'help', 'about'];

describe('rail sections', () => {
  it('puts every page in exactly one section', () => {
    for (const sections of [JA, KO]) {
      const all = sections.flatMap((s) => s.pages.map((p) => p.id));
      expect(new Set(all).size).toBe(all.length);
      for (const p of PAGES) expect(all, p).toContain(p);
    }
    expect(sectionOf(JA, 'ja-kanji').id).toBe('study');
    expect(sectionOf(KO, 'ko-hangul').id).toBe('study');
    expect(sectionOf(JA, 'mistakes').id).toBe('notes');
    expect(sectionOf(KO, 'shadowing').id).toBe('speak');
    expect(sectionOf(KO, 'conjugation').id).toBe('grammar');
    expect(sectionOf(KO, 'reading').id).toBe('study');
  });

  it('has a glyph for each main section in each language, and distinct ones', () => {
    for (const lang of ['ja', 'ko'] as const) {
      const glyphs = MAIN_SECTIONS.map((id) => JA.find((s) => s.id === id)!.glyph[lang]);
      expect(glyphs.every((g) => g && g.length > 0), lang).toBe(true);
      expect(new Set(glyphs).size).toBe(glyphs.length);
    }
    expect(JA.find((s) => s.id === 'today')!.glyph.ja).toBe('今');
  });

  it('falls back to Today for unknown pages', () => {
    expect(sectionOf(JA, 'nope').id).toBe('today');
  });

  it('opens the last visited page of a section, if it still exists', () => {
    const study = sectionOf(JA, 'vocab');
    expect(landingPage(study, {})).toBe('flashcards');
    expect(landingPage(study, { study: 'ja-kanji' })).toBe('ja-kanji');
    // Switched to Korean: the Japanese kanji page is not in Korean's Study section.
    expect(landingPage(sectionOf(KO, 'vocab'), { study: 'ja-kanji' })).toBe('flashcards');
  });
});

describe('navTarget', () => {
  const pages = { dashboard: 1, 'study-now': 2, settings: 3 };

  it('accepts a page the app has', () => {
    expect(navTarget('study-now', pages)).toBe('study-now');
    expect(navTarget('settings', pages)).toBe('settings');
  });

  it('rejects anything else', () => {
    for (const raw of [undefined, null, 1, {}, ['settings'], '', 'Settings', 'unknown', 'constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(navTarget(raw, pages), String(raw)).toBeNull();
    }
  });
});
