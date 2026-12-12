import { describe, expect, it } from 'vitest';
import { isFindKey, type FindKeyLike } from './findKey';

const press = (over: Partial<FindKeyLike> = {}): FindKeyLike =>
  ({ key: 'f', code: 'KeyF', ctrlKey: true, altKey: false, metaKey: false, shiftKey: false, ...over });

describe('isFindKey', () => {
  it('accepts Ctrl+F in either case and nothing with extra modifiers', () => {
    expect(isFindKey(press())).toBe(true);
    expect(isFindKey(press({ key: 'F' }))).toBe(true);
    expect(isFindKey(press({ ctrlKey: false }))).toBe(false);
    expect(isFindKey(press({ altKey: true }))).toBe(false);
    expect(isFindKey(press({ metaKey: true }))).toBe(false);
    expect(isFindKey(press({ shiftKey: true }))).toBe(false);
    expect(isFindKey(press({ key: 'k', code: 'KeyK' }))).toBe(false);
  });

  it('uses the physical key when the layout or IME gives no Latin letter', () => {
    expect(isFindKey(press({ key: 'а' }))).toBe(true); // Russian
    expect(isFindKey(press({ key: 'ㄹ' }))).toBe(true); // Korean
    expect(isFindKey(press({ key: 'Process' }))).toBe(true); // IME
    expect(isFindKey(press({ key: 'л', code: 'KeyK' }))).toBe(false);
  });

  it('follows the typed letter on Latin layouts that move F', () => {
    expect(isFindKey(press({ code: 'KeyY' }))).toBe(true); // Dvorak Ctrl+F
    expect(isFindKey(press({ key: 'u' }))).toBe(false); // Dvorak Ctrl+U, on the physical F key
  });

  it('accepts keys sent by other software without a code', () => {
    expect(isFindKey(press({ code: '' }))).toBe(true);
  });
});
