import type { WrappedResponse, WrappedTitle } from '@seen/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api.js';
import { WrappedScreen } from './WrappedScreen.js';

const dune: WrappedTitle = {
  id: 'i1',
  mediaType: 'movie',
  tmdbId: 1,
  title: 'Dune',
  releaseYear: 2021,
  posterUrl: null,
  rating: 9,
  tmdbRating: { average: 7.8, count: 100 },
  episodes: 0,
  minutes: 0,
  firstOn: '2025-03-02',
};
const base: WrappedResponse = {
  year: 2025,
  years: [2026, 2025],
  totals: {
    movies: 1,
    series: 0,
    games: 0,
    episodes: 0,
    movieMinutes: 155,
    playMinutes: 0,
    days: 1,
  },
  months: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  favourites: [dune],
  topMovies: [],
  likedSeries: [],
  topSeries: [],
  topGames: [],
  genres: [],
  first: dune,
  streak: null,
  disagreement: null,
  habits: null,
};

function open(data: WrappedResponse) {
  vi.spyOn(api, 'wrapped').mockResolvedValue(data);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/library/wrapped/2025']}>
        <Routes>
          <Route path="/library/wrapped/:year" element={<WrappedScreen />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('WrappedScreen', () => {
  it('shows only the sections that have data', async () => {
    open(base);
    expect(await screen.findByText('1 movie')).toBeInTheDocument();
    expect(api.wrapped).toHaveBeenCalledWith(2025);
    expect(screen.getByText('2h 35m')).toBeInTheDocument();
    expect(screen.getByText('March was your busiest month')).toBeInTheDocument();
    const favourites = within(screen.getByRole('region', { name: 'Your favourites' }));
    expect(favourites.getByRole('link')).toHaveAttribute('href', '/library/i1');
    expect(screen.queryByText('Most played games')).toBeNull();
    expect(screen.queryByText('Longest streak')).toBeNull();
  });

  it('explains an empty year and links to the others', async () => {
    open({ ...base, favourites: [], first: null, months: Array(12).fill(0) });
    expect(await screen.findByText('Nothing logged in 2025')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '2026' })).toHaveAttribute(
      'href',
      '/library/wrapped/2026',
    );
  });
});
