import { describe, expect, it } from 'vitest';
import { boxDistance, hills, huesOf } from './wrappedLight.js';

const pixels = (...colours: [number, number, number][]) =>
  new Uint8ClampedArray(colours.flatMap((c) => [...c, 255]));

describe('the light of a picture', () => {
  it('takes the two hues that fill the poster', () => {
    const [main, accent] = huesOf(pixels([220, 30, 30], [220, 30, 30], [30, 60, 220]), 0);
    // In oklch, red is near 29 degrees and blue near 264.
    expect(Math.abs(main - 29)).toBeLessThan(15);
    expect(Math.abs(accent - 264)).toBeLessThan(15);
  });

  it('uses the given hue for a black and white poster', () => {
    expect(huesOf(pixels([10, 10, 10], [128, 128, 128], [250, 250, 250]), 200)).toEqual([200, 280]);
  });

  it('is the same every time', () => {
    expect(hills(120, 340, 90, 5)).toBe(hills(120, 340, 90, 5));
    expect(hills(120, 340, 90, 5)).not.toBe(hills(120, 340, 90, 6));
  });

  it('measures the distance to a cover', () => {
    const box = { x: 10, y: 10, w: 100, h: 100 };
    expect(boxDistance(130, 60, box)).toBe(20);
    expect(boxDistance(60, 60, box)).toBeLessThan(0);
  });
});
