/**
 * Ids of the learner's own decks and cards. Built-in cards are "v:..." and "k:..." (languages/cardIds.ts); own
 * cards are "c:<deck id>:<card id>", so the deck a schedule belongs to is known without loading any deck content.
 * Kept tiny and free of other imports: the mini window uses it to check ids it receives.
 */

const PART_RE = /^[a-z0-9]{8}$/;
const CARD_RE = /^c:([a-z0-9]{8}):([a-z0-9]{8})$/;
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const PART_LEN = 8;

/** A deck id or the card part of a card id: 8 lowercase letters or digits. */
export const isIdPart = (v: unknown): v is string => typeof v === 'string' && PART_RE.test(v);

export const customCardId = (deckId: string, cardId: string): string => `c:${deckId}:${cardId}`;

export const isCustomCardId = (v: unknown): v is string => typeof v === 'string' && CARD_RE.test(v);

/** The deck and card parts of an own card id, or null for anything else (built-in ids included). */
export function parseCustomCardId(id: string): { deck: string; card: string } | null {
  const m = CARD_RE.exec(id);
  return m ? { deck: m[1], card: m[2] } : null;
}

/** True for an id with the own-card prefix, well formed or not (used to drop damaged ones). */
export const hasCustomPrefix = (id: string): boolean => id.startsWith('c:');

/** A new random id part that `taken` does not already use. Random from the OS (crypto), so ids never repeat. */
export function newIdPart(taken: (id: string) => boolean, random: (n: number) => Uint8Array = cryptoBytes): string {
  for (;;) {
    const bytes = random(PART_LEN);
    const id = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
    if (!taken(id)) return id;
  }
}

function cryptoBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}
