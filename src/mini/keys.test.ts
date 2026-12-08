// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { isControlTarget } from './keys';

const html = (markup: string) => { document.body.innerHTML = markup; return document.body.firstElementChild!; };

describe('isControlTarget', () => {
  it('is true for buttons, links and form fields, and for things inside a button', () => {
    expect(isControlTarget(html('<button>Close</button>'))).toBe(true);
    expect(isControlTarget(html('<button><svg><path/></svg></button>').querySelector('path'))).toBe(true);
    expect(isControlTarget(html('<a href="#x">Open</a>'))).toBe(true);
    expect(isControlTarget(html('<input />'))).toBe(true);
    expect(isControlTarget(html('<div role="button">x</div>'))).toBe(true);
  });

  it('is false for the page itself and plain content', () => {
    expect(isControlTarget(document.body)).toBe(false);
    expect(isControlTarget(html('<p>word</p>'))).toBe(false);
    expect(isControlTarget(null)).toBe(false);
    expect(isControlTarget(window)).toBe(false);
  });
});
