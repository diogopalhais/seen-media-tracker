import type { MediaType, SearchResult } from '@seen/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api.js';
import { queryKeys } from '../lib/queries.js';
import { SearchScreen } from './SearchScreen.js';

const result = (mediaType: MediaType, tmdbId: number) =>
  ({
    mediaType,
    tmdbId,
    title: `${mediaType} ${tmdbId}`,
    releaseYear: 2020,
    posterUrl: null,
    tmdbRating: { average: null, count: 0 },
    inLibrary: false,
  }) as unknown as SearchResult;
const many = (mediaType: MediaType, n: number) =>
  Array.from({ length: n }, (_, i) => result(mediaType, i + 1));

describe('SearchScreen with games', () => {
  it('groups games under All, shortens both groups and opens the full lists', async () => {
    const search = vi.spyOn(api, 'search').mockImplementation(async (_q, type) => ({
      results: type === 'game' ? many('game', 7) : many('movie', 8),
      page: 1,
      hasMore: false,
    }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(queryKeys.session, {
      ok: true,
      authenticated: true,
      expiresAt: null,
      features: { games: true, steam: false },
    });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <SearchScreen />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const field = screen.getByLabelText('Search movies, series and games');
    fireEvent.change(field, { target: { value: 'dune' } });

    const games = await screen.findByRole('region', { name: 'Games' }, { timeout: 2000 });
    const movies = screen.getByRole('region', { name: 'Movies and series' });
    expect(within(games).getAllByRole('link')).toHaveLength(5);
    expect(within(movies).getAllByRole('link')).toHaveLength(5);

    fireEvent.click(within(movies).getByRole('button', { name: /Show all 8/ }));
    expect(within(movies).getAllByRole('link')).toHaveLength(8);

    fireEvent.click(within(games).getByRole('button', { name: /Show all 7/ }));
    await waitFor(() => expect(screen.getAllByRole('link')).toHaveLength(7));
    expect(search).toHaveBeenCalledWith('dune', 'game', 1, expect.anything());
  });
});
