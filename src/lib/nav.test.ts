import { describe, expect, it } from 'vitest';
import { SHORTCUT_SECTIONS, landingPage, menuSections, navTarget, pageTitle, sectionOf } from './nav';

const JA = menuSections([{ id: 'ja-kana', label: 'Kana trainer' }, { id: 'ja-kanji', label: 'Kanji' }]);
const KO = menuSections([{ id: 'ko-hangul', label: 'Hangul trainer' }]);
const PAGES = ['dashboard', 'path', 'study-now', 'flashcards', 'decks', 'vocab', 'reading', 'grammar', 'conjugation', 'listening', 'pronunciation', 'shadowing', 'journal', 'mistakes', 'activity', 'settings', 'help', 'about'];

describe('menu areas', () => {
  it('puts every page in exactly one area', () => {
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

  it('has a word for each numbered area in each language, and distinct ones', () => {
    for (const lang of ['ja', 'ko'] as const) {
      const glyphs = SHORTCUT_SECTIONS.map((id) => JA.find((s) => s.id === id)!.glyph[lang]);
      expect(glyphs.every((g) => g && g.length > 0), lang).toBe(true);
      expect(new Set(glyphs).size).toBe(glyphs.length);
    }
    expect(JA.find((s) => s.id === 'today')!.glyph.ja).toBe('今');
  });

  it('falls back to Today for unknown pages', () => {
    expect(sectionOf(JA, 'nope').id).toBe('today');
  });

  it('names the page in the toolbar, also when the menu does not list it', () => {
    expect(pageTitle(sectionOf(JA, 'path'), 'path')).toBe('Learning path');
    expect(pageTitle(sectionOf(JA, 'study-now'), 'study-now')).toBe('Study now');
  });

  it('opens the last visited page of an area, if it still exists', () => {
    const study = sectionOf(JA, 'vocab');
    expect(landingPage(study, {})).toBe('flashcards');
    expect(landingPage(study, { study: 'ja-kanji' })).toBe('ja-kanji');
    // Switched to Korean: the Japanese kanji page is not in Korean's Study section.
    expect(landingPage(sectionOf(KO, 'vocab'), { study: 'ja-kanji' })).toBe('flashcards');
  });

  it('opens Today itself after a page that is only reached from Today', () => {
    expect(landingPage(sectionOf(JA, 'dashboard'), { today: 'study-now' })).toBe('dashboard');
    expect(landingPage(sectionOf(JA, 'dashboard'), { today: 'path' })).toBe('dashboard');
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
