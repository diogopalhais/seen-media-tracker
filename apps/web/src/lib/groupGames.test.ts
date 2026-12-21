import type { LibraryItemSummary } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { type GridEntry, groupGames } from './groupGames.js';

const item = (id: string, lastWatchedOn: string, mediaType = 'movie') =>
  ({ id, lastWatchedOn, mediaType }) as LibraryItemSummary;
const names = (entries: GridEntry[]) =>
  entries.map((e) => (e.kind === 'item' ? e.item.id : `games:${e.games.length}`));

describe('groupGames', () => {
  const items = [item('a', '2026-12-21'), item('b', '2026-12-10'), item('c', '2026-12-01')];
  const games = [item('g1', '2026-12-15', 'game'), item('g2', '2026-12-02', 'game')];

  it('puts one tile at the date of the latest game', () => {
    expect(names(groupGames(items, games, false))).toEqual(['a', 'games:2', 'b', 'c']);
  });

  it('drops games an older API still sends in the list', () => {
    const mixed = [...items, ...games];
    expect(names(groupGames(mixed, games, false))).toEqual(['a', 'games:2', 'b', 'c']);
  });

  it('waits for the page the tile belongs to, and ends the list with it otherwise', () => {
    const old = games.map((g) => ({ ...g, lastWatchedOn: '2020-01-01' }));
    expect(names(groupGames(items, old, true))).toEqual(['a', 'b', 'c']);
    expect(names(groupGames(items, old, false))).toEqual(['a', 'b', 'c', 'games:2']);
  });

  it('keeps a single game as a normal card', () => {
    expect(names(groupGames(items, games.slice(0, 1), false))).toEqual(['a', 'g1', 'b', 'c']);
    expect(names(groupGames(items, [], false))).toEqual(['a', 'b', 'c']);
  });
});
