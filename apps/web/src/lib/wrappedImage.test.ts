import type { WrappedResponse } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { sharePosterUrl, shareStats, yearCovers, yearSummary } from './wrappedImage.js';

const data: WrappedResponse = {
  year: 2026,
  years: [2026],
  totals: {
    movies: 1,
    series: 2,
    games: 3,
    episodes: 0,
    movieMinutes: 120,
    playMinutes: 0,
    days: 1,
  },
  months: Array(12).fill(0),
  favourites: [],
  topMovies: [],
  likedSeries: [],
  topSeries: [],
  topGames: [],
  genres: [],
  first: null,
  streak: null,
  disagreement: null,
  habits: null,
};

describe('the shared picture', () => {
  it('says "so far" only during the year itself', () => {
    expect(yearSummary(data, '2026-12-27')).toBe('1 movie, 2 series and 3 games so far');
    expect(yearSummary(data, '2027-01-02')).toBe('1 movie, 2 series and 3 games');
  });

  it('leaves out numbers that are zero', () => {
    expect(shareStats(data)).toEqual([
      { value: '2h', label: 'of movies' },
      { value: '1', label: 'active day' },
    ]);
    expect(yearCovers(data)).toEqual([]);
  });

  it('asks for a larger poster, apart from the cached one', () => {
    expect(sharePosterUrl('https://image.tmdb.org/t/p/w342/a.jpg')).toBe(
      'https://image.tmdb.org/t/p/w780/a.jpg?share',
    );
  });
});
