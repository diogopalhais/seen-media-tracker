import type { WrappedResponse, WrappedTitle } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { slidesFor } from './wrappedSlides.js';
import { stampsFor } from './wrappedStory.js';

const title: WrappedTitle = {
  id: 'i1',
  mediaType: 'tv',
  tmdbId: 1,
  title: 'Dexter',
  releaseYear: 1990,
  posterUrl: null,
  rating: 4,
  tmdbRating: { average: 7.1, count: 100 },
  episodes: 8,
  minutes: 0,
  firstOn: '2026-01-01',
};
const year: WrappedResponse = {
  year: 2026,
  years: [2026],
  totals: {
    movies: 0,
    series: 1,
    games: 0,
    episodes: 8,
    movieMinutes: 0,
    playMinutes: 0,
    days: 1,
  },
  months: [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  favourites: [],
  topMovies: [],
  likedSeries: [{ ...title, onTime: 0 }],
  topSeries: [title],
  topGames: [],
  genres: [],
  first: null,
  streak: null,
  disagreement: null,
  habits: null,
};
const habits = {
  ratingGap: null,
  binge: null,
  weekday: null,
  fresh: 0,
  oldest: null,
  rewatch: null,
  genres: 0,
};
const ids = (data: WrappedResponse) => stampsFor(data).map((s) => s.id);

describe('stamps', () => {
  it('are given only for habits the year shows', () => {
    expect(ids(year)).toEqual([]);
    expect(ids({ ...year, habits })).toEqual([]);
    expect(ids({ ...year, habits: { ...habits, ratingGap: -0.7 } })).toEqual(['tough']);
    expect(ids({ ...year, habits: { ...habits, ratingGap: 0.7 } })).toEqual(['soft']);
    expect(ids({ ...year, habits: { ...habits, weekday: 1, oldest: title } })).toEqual([
      'weekday',
      'oldest',
    ]);
  });
});

describe('slides', () => {
  const ids = (data: WrappedResponse) => slidesFor(data).map((s) => s.id);

  it('leave out what the year has too little data for', () => {
    expect(ids({ ...year, likedSeries: [] })).toEqual(['summary', 'total']);
  });

  it('give movies, shows and games one each', () => {
    const movie: WrappedTitle = { ...title, mediaType: 'movie' };
    const game: WrappedTitle = { ...title, mediaType: 'game', minutes: 60 };
    expect(ids({ ...year, topMovies: [movie], topGames: [game] })).toEqual([
      'summary',
      'movies',
      'shows',
      'games',
      'total',
    ]);
  });

  it('use the favourites of a kind that has no list', () => {
    expect(ids({ ...year, likedSeries: [], favourites: [title] })).toContain('shows');
  });
});
