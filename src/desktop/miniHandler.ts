/**
 * The main window's side of the mini window protocol (src/lib/miniProtocol.ts): answers requests from the state it
 * owns and applies ratings and new cards through the same store updates as the rest of the app.
 */
import type { AppState, LangId } from '../lib/types';
import type { LanguageConfig } from '../languages/types';
import type { StudySource } from '../lib/customDecks';
import { getProgress } from '../lib/defaults';
import { updateLangProgress } from '../lib/store';
import { previewIntervals, review, type Grade } from '../lib/srs';
import { isInStudy, withNewCard } from '../lib/cards';
import { applyRating } from '../lib/rating';
import { buildQueue } from '../features/flashcards/queue';
import { MINI_REVIEW_LIMIT, type DataFor, type Intervals, type MiniCard, type MiniRequest, type MiniRequestKind, type MiniResponse, type MiniSettings } from '../lib/miniProtocol';

export interface MainContext {
  /** The latest state (read through a ref, so a listener registered once never sees an old copy). */
  state: AppState;
  /** The active language's full config. */
  lang: LanguageConfig;
  update: (fn: (s: AppState) => AppState) => void;
  /** Built-in plus own decks with their card views; the language's built-in decks when absent. */
  study?: StudySource;
  /**
   * For an add in the language that is not active: whether that language has the card, checked before the request is
   * handled (null: its lists could not be read). Without it such an add is refused.
   */
  otherLangCard?: { lang: LangId; cardId: string; known: boolean | null };
  now?: Date;
}

const sourceOf = (ctx: MainContext): StudySource => ctx.study ?? { decks: ctx.lang.decks, cardView: ctx.lang.cardView };

/** Look-up only offers built-in cards, so an add must name one of them. Null: the check could not be made. */
function isBuiltInCard(ctx: MainContext, lang: LangId, id: string): boolean | null {
  if (lang === ctx.lang.id) return ctx.lang.cardView(id) !== null;
  const c = ctx.otherLangCard;
  return c?.lang === lang && c.cardId === id ? c.known : false;
}

const toIntervals = (r: Record<number, string>): Intervals => ({ 1: r[1] ?? '', 2: r[2] ?? '', 3: r[3] ?? '', 4: r[4] ?? '' });
/** The reply to `req`: its data must be the shape DataFor gives that request kind. */
const ok = <K extends MiniRequestKind>(req: { id: string; kind: K }, data: DataFor[K]): MiniResponse => ({ id: req.id, ok: true, data });
const fail = (id: string, error: string): MiniResponse => ({ id, ok: false, error });

/** Due cards of the active language, as the Flashcards page would queue them (same decks and level), capped. */
export function dueCards(ctx: MainContext): { cards: MiniCard[]; total: number } {
  const { state, lang } = ctx;
  const now = ctx.now ?? new Date();
  const p = getProgress(state, lang.id);
  const study = sourceOf(ctx);
  const due = buildQueue(study.decks, 'all', p, state.settings.level, 0, now).due;
  const cards: MiniCard[] = [];
  for (const id of due) {
    if (cards.length >= MINI_REVIEW_LIMIT) break;
    const v = study.cardView(id);
    const stored = p.cards[id];
    if (!v || !stored) continue;
    const card: MiniCard = { id, front: v.front, word: v.word, reading: v.reading, meaning: v.meaning, speak: v.speak, due: stored.due, intervals: toIntervals(previewIntervals(stored, now)) };
    if (v.frontLarge) card.frontLarge = true;
    if (v.speakKey) card.speakKey = v.speakKey;
    cards.push(card);
  }
  return { cards, total: due.length };
}

function miniSettings({ settings: s }: AppState): MiniSettings {
  return { audioSource: s.audioSource, voices: s.voices, sounds: s.sounds, soundVolume: s.soundVolume };
}

export function handleMiniRequest(req: MiniRequest, ctx: MainContext): MiniResponse {
  const { state, lang, update } = ctx;
  const now = ctx.now ?? new Date();
  switch (req.kind) {
    case 'settings':
      return ok(req, { lang: lang.id, ttsLocale: lang.ttsLocale, settings: miniSettings(state) });
    case 'hello': {
      const settings = miniSettings(state);
      const { cards, total } = dueCards(ctx);
      return ok(req, { lang: lang.id, ttsLocale: lang.ttsLocale, settings, due: cards, dueTotal: total });
    }
    case 'rate': {
      if (req.lang !== lang.id) return fail(req.id, 'kotoba switched to another language. Open quick review again.');
      const stored = getProgress(state, lang.id).cards[req.cardId];
      const view = sourceOf(ctx).cardView(req.cardId);
      if (!stored || !view) return fail(req.id, 'This card is no longer in your flashcards.');
      // A repeat of a rating that was already saved (the first answer came back too late): do nothing, say it is saved.
      if (stored.due !== req.due) return ok(req, { intervals: toIntervals(previewIntervals(stored, now)), alreadySaved: true });
      const grade = req.grade as Grade;
      update((s) => updateLangProgress(s, lang.id, (p) => applyRating(p, req.cardId, grade, view, now)));
      // Same card and time as the update above, so this is the card that was saved (FSRS fuzz is seeded).
      return ok(req, { intervals: toIntervals(previewIntervals(review(stored, grade, now), now)) });
    }
    case 'add': {
      const known = isBuiltInCard(ctx, req.lang, req.cardId);
      if (known === null) return fail(req.id, 'kotoba could not check this word. Try again.');
      if (!known) return fail(req.id, 'kotoba does not know this word.');
      const exists = Object.hasOwn(getProgress(state, req.lang).cards, req.cardId);
      if (!exists) update((s) => updateLangProgress(s, req.lang, (p) => withNewCard(p, req.cardId, now)));
      const inStudy = req.lang === lang.id ? isInStudy(lang.decks, state.settings.level, req.cardId) : null;
      return ok(req, { added: !exists, inStudy });
    }
    case 'has': {
      const cards = state.progress[req.lang]?.cards ?? {};
      return ok(req, { ids: req.cardIds.filter((id) => Object.hasOwn(cards, id)) });
    }
  }
}
