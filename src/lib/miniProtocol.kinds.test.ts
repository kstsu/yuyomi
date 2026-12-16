import { describe, expect, it } from 'vitest';
import { MINI_REQUEST_KINDS } from './miniProtocol';
import rust from '../../src-tauri/src/desktop/mini.rs?raw';

describe('request kinds', () => {
  it('match the allow-list of the Rust relay', () => {
    const list = /const REQUEST_KINDS: \[&str; \d+\] = \[([^\]]*)\]/.exec(rust)?.[1];
    expect(list).toBeDefined();
    const kinds = [...(list ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect([...kinds].sort()).toEqual([...MINI_REQUEST_KINDS].sort());
  });
});
