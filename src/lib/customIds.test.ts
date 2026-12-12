import { describe, expect, it } from 'vitest';
import { customCardId, hasCustomPrefix, isCustomCardId, isIdPart, newIdPart, parseCustomCardId } from './customIds';

describe('own card ids', () => {
  it('builds and reads back an own card id', () => {
    const id = customCardId('deckaaaa', 'card0001');
    expect(id).toBe('c:deckaaaa:card0001');
    expect(isCustomCardId(id)).toBe(true);
    expect(parseCustomCardId(id)).toEqual({ deck: 'deckaaaa', card: 'card0001' });
  });

  it('rejects built-in and malformed ids', () => {
    for (const id of ['v:v5-1', 'k:水', 'c:deckaaaa', 'c:DECKAAAA:card0001', 'c:deckaaa:card0001', 'c:deckaaaa:card0001:x', '__proto__']) {
      expect(isCustomCardId(id)).toBe(false);
      expect(parseCustomCardId(id)).toBeNull();
    }
    expect(isCustomCardId(42)).toBe(false);
    expect(isIdPart('abc')).toBe(false);
    expect(isIdPart('abcd1234')).toBe(true);
  });

  it('tells own ids apart by prefix even when damaged', () => {
    expect(hasCustomPrefix('c:broken')).toBe(true);
    expect(hasCustomPrefix('v:v5-1')).toBe(false);
  });

  it('makes a new id that is not taken', () => {
    const rolls = [new Uint8Array(8).fill(0), new Uint8Array(8).fill(1)];
    const random = () => rolls.shift()!;
    expect(newIdPart((id) => id === 'aaaaaaaa', random)).toBe('bbbbbbbb');
    expect(isIdPart(newIdPart(() => false))).toBe(true);
  });
});
