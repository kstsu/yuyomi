import { describe, expect, it } from 'vitest';
import { isDayKey } from './dates';

describe('isDayKey', () => {
  it('accepts real calendar days', () => {
    for (const d of ['2026-12-16', '2024-02-29', '2026-01-01', '2026-12-31']) expect(isDayKey(d), d).toBe(true);
  });

  it('rejects days that do not exist', () => {
    for (const d of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '2026-12-00', '0000-01-01']) expect(isDayKey(d), d).toBe(false);
  });

  it('rejects anything that is not a YYYY-MM-DD string', () => {
    for (const d of [undefined, null, 20261216, {}, '', '2026-1-1', '2026-12-16T00:00', ' 2026-12-16', '2026/12/16']) expect(isDayKey(d), String(d)).toBe(false);
  });
});
