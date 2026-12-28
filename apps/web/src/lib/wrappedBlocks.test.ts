import { describe, expect, it } from 'vitest';
import { blocksWidth, hasBlocks } from './wrappedBlocks.js';

describe('block letters', () => {
  it('exist for the numbers, the English letters and the signs in genre names', () => {
    expect(hasBlocks('0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ')).toBe(true);
    expect(hasBlocks('Action & Adventure, Sci-Fi 7.1/10')).toBe(true);
    expect(hasBlocks('Animação')).toBe(false);
  });

  it('grow with the text and with the height', () => {
    expect(blocksWidth('10', 100)).toBeGreaterThan(blocksWidth('1', 100));
    expect(blocksWidth('10', 200)).toBeCloseTo(blocksWidth('10', 100) * 2, -1);
  });
});
