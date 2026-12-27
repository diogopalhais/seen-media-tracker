import { describe, expect, it } from 'vitest';
import { PULL_THRESHOLD, pullOffset, queriesOn } from './pull.js';

describe('pullOffset', () => {
  it('ignores upward movement and slows down as the pull grows', () => {
    expect(pullOffset(-20, 800)).toBe(0);
    const first = pullOffset(50, 800);
    const later = pullOffset(350, 800) - pullOffset(300, 800);
    expect(first).toBeGreaterThan(25);
    expect(later).toBeLessThan(first);
  });

  it('reaches the threshold with a comfortable pull', () => {
    expect(pullOffset(100, 800)).toBeLessThan(PULL_THRESHOLD);
    expect(pullOffset(140, 800)).toBeGreaterThan(PULL_THRESHOLD);
  });
});

describe('queriesOn', () => {
  it('reloads only what the screen shows', () => {
    expect(queriesOn('/library')).toEqual(['library']);
    expect(queriesOn('/library/1/season/2')).toEqual(['library-item', 'title', 'season']);
    expect(queriesOn('/library/wrapped/2026')).toEqual(['library']);
    expect(queriesOn('/settings')).toContain('steam-status');
  });
});
