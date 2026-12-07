import { isValidElement, type ReactElement } from 'react';
import { MotionConfig } from 'motion/react';
import { describe, expect, it } from 'vitest';
import { MotionRoot } from './motion';

describe('motion setup', () => {
  it('ignores the operating system reduced-motion setting', () => {
    const el = MotionRoot({ children: null }) as ReactElement<{ reducedMotion: string }>;
    expect(isValidElement(el)).toBe(true);
    expect(el.type).toBe(MotionConfig);
    expect(el.props.reducedMotion).toBe('never');
  });

});
