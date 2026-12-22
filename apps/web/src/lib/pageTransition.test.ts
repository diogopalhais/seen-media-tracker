import { describe, expect, it } from 'vitest';
import { directionOf } from './pageTransition.js';

const at = (path: string, index: number) => ({ path, index });

describe('directionOf', () => {
  it('goes forward into a title and a season, and back out', () => {
    expect(directionOf(at('/library', 0), at('/library/1', 1))).toBe('forward');
    expect(directionOf(at('/library', 0), at('/library/1/season/2', 1))).toBe('forward');
    expect(directionOf(at('/library/1', 1), at('/library', 0))).toBe('back');
  });

  it('goes back to the parent even when that is a new history entry', () => {
    expect(directionOf(at('/library/1/season/2', 1), at('/library/1', 2))).toBe('back');
  });

  it('follows history between seasons', () => {
    expect(directionOf(at('/library/1/season/1', 2), at('/library/1/season/2', 3))).toBe('forward');
    expect(directionOf(at('/library/1/season/2', 3), at('/library/1/season/1', 2))).toBe('back');
  });

  it('does not animate tab switches or a change of query only', () => {
    expect(directionOf(at('/library/1', 1), at('/discover', 2))).toBeNull();
    expect(directionOf(at('/library/1', 1), at('/library/1', 2))).toBeNull();
  });
});
