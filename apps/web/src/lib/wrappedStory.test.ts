import type { WrappedResponse, WrappedTitle } from '@seen/shared';
import { describe, expect, it } from 'vitest';
import { slidesFor } from './wrappedSlides.js';
import { SIGNS, signReason, stampsFor } from './wrappedStory.js';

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
  topSeries: [title],
  topGames: [],
  genres: [],
  first: null,
  streak: null,
  disagreement: null,
  sign: null,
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

describe('signs', () => {
  it('join only stars that exist', () => {
    for (const { stars, lines } of Object.values(SIGNS))
      for (const [a, b] of lines) {
        expect(stars[a]).toBeDefined();
        expect(stars[b]).toBeDefined();
      }
  });

  it('say how far the year is from the usual', () => {
    const of = (ratio: number) => signReason({ ...year, sign: { id: 'sport', titles: 8, ratio } });
    expect(of(7.3)).toBe('Sport and racing: 7 times the usual share.');
    expect(of(1.3)).toBe('Sport and racing: 1.3 times the usual share.');
    expect(of(1)).toBe('Sport and racing: 8 titles this year.');
  });
});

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
  it('leave out what the year has too little data for', () => {
    expect(slidesFor(year).map((s) => s.id)).toEqual(['summary', 'ticket', 'receipt']);
    expect(slidesFor({ ...year, topSeries: [title, title, title] }).map((s) => s.id)).toContain(
      'series',
    );
  });
});
