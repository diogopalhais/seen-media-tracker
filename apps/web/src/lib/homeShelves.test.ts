import type { LibraryItemSummary } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { homeShelves } from './homeShelves.js';

const TODAY = '2026-12-21';
type Pointer = [season: number, episode: number];
const series = (
  id: string,
  lastWatchedOn: string,
  kind: 'new_episode' | 'upcoming',
  [seasonNumber, episodeNumber]: Pointer,
  next: Pointer | null,
) =>
  ({
    id,
    lastWatchedOn,
    release: { kind, episode: { seasonNumber, episodeNumber, name: '', airDate: '2026-12-20' } },
    progress: {
      status: next ? 'behind' : 'up_to_date',
      exact: true,
      behind: next ? 3 : 0,
      nextUp: next && { seasonNumber: next[0], episodeNumber: next[1] },
    },
  }) as LibraryItemSummary;
const ids = (s: ReturnType<typeof homeShelves>) => ({
  continuing: s.continuing.map((i) => i.id),
  newSeasons: s.newSeasons.map((i) => i.id),
});

describe('homeShelves', () => {
  it('shows a series once, and keeps one that is caught up beside those being watched', () => {
    const watching = series('watching', '2026-12-21', 'new_episode', [2, 8], [2, 6]);
    const waiting = series('waiting', '2026-12-14', 'upcoming', [3, 4], null);
    expect(ids(homeShelves([watching], [watching, waiting], TODAY))).toEqual({
      continuing: ['watching', 'waiting'],
      newSeasons: [],
    });
  });

  it('separates a new season from a series dropped partway', () => {
    const released = series('released', '2025-10-20', 'new_episode', [2, 10], [2, 1]);
    const premiere = series('premiere', '2022-01-09', 'upcoming', [6, 1], [3, 1]);
    const dropped = series('dropped', '2019-07-07', 'new_episode', [9, 10], [1, 3]);
    const midSeason = series('mid-season', '2022-01-09', 'upcoming', [6, 5], [3, 1]);
    const droppedPremiere = series('dropped-premiere', '2022-01-09', 'upcoming', [6, 1], [3, 4]);
    expect(
      ids(homeShelves([], [released, dropped, droppedPremiere, midSeason, premiere], TODAY)),
    ).toEqual({
      continuing: [],
      newSeasons: ['released', 'mid-season', 'premiere'],
    });
  });
});
