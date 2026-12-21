import type { LibraryItemSummary } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { seriesStanding } from './LibraryScreen.js';

const base: LibraryItemSummary = {
  id: 'i1',
  mediaType: 'tv',
  tmdbId: 1,
  title: 'Show',
  releaseYear: 2022,
  posterUrl: null,
  rating: null,
  tmdbRating: { average: null, count: 0 },
  lastWatchedOn: '2026-09-01',
  watchCount: 0,
  episodesWatched: 12,
  minutesPlayed: 0,
  lastSeason: null,
  release: null,
  progress: null,
  muted: false,
};
const behind = (n: number, next: number) => ({
  status: 'behind' as const,
  aired: 18,
  total: 19,
  behind: n,
  exact: true,
  nextUp: { seasonNumber: 2, episodeNumber: next },
});

describe('seriesStanding in the grid', () => {
  it('reads the standing before the ticked count', () => {
    expect(seriesStanding(base)).toBe('12 eps');
    expect(seriesStanding({ ...base, progress: behind(3, 7) })).toBe('3 left');
    expect(
      seriesStanding({
        ...base,
        progress: { ...behind(0, 7), status: 'up_to_date', nextUp: null },
      }),
    ).toBe('Up to date');
    expect(
      seriesStanding({ ...base, progress: { ...behind(0, 7), status: 'watched', nextUp: null } }),
    ).toBe('Watched');
    expect(seriesStanding({ ...base, progress: { ...behind(5, 1), exact: false } })).toBe(
      'New episodes',
    );
    expect(seriesStanding({ ...base, muted: true, progress: behind(3, 7) })).toBe('Not following');
    expect(seriesStanding({ ...base, mediaType: 'movie' })).toBeNull();
  });
});
