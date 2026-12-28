import type { MediaType, TitleDetails, WatchlistItem } from '@seen/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WatchlistButton } from '../components/WatchlistButton.js';
import { ApiError, api } from '../lib/api.js';
import { queryKeys, useTitleQuery } from '../lib/queries.js';
import { WatchlistScreen } from './WatchlistScreen.js';

const item = (mediaType: MediaType, tmdbId: number, releaseDate: string): WatchlistItem => ({
  mediaType,
  tmdbId,
  title: `${mediaType} ${tmdbId}`,
  releaseYear: Number(releaseDate.slice(0, 4)),
  releaseDate,
  posterUrl: null,
  tmdbRating: { average: null, count: 0 },
  addedAt: '2026-09-01T00:00:00.000Z',
});

function wrap(ui: React.ReactNode, title?: TitleDetails) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  qc.setQueryData(queryKeys.session, {
    ok: true,
    authenticated: true,
    expiresAt: null,
    features: { games: true, steam: false },
  });
  if (title) qc.setQueryData(queryKeys.title(title.mediaType, title.tmdbId), title);
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.restoreAllMocks());

describe('WatchlistScreen', () => {
  it('lists saved titles, dates the ones not out yet, and filters by kind', async () => {
    vi.spyOn(api, 'watchlist').mockResolvedValue({
      items: [item('movie', 1, '2999-05-04'), item('game', 2, '2020-09-17')],
    });
    wrap(<WatchlistScreen />);
    const links = await screen.findAllByRole('link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/watchlist/movie/1',
      '/watchlist/game/2',
    ]);
    expect(links[0]).toHaveTextContent(/Out .*2999/);
    expect(links[1]).toHaveTextContent('2020');

    fireEvent.click(screen.getByRole('radio', { name: 'Games' }));
    expect(screen.getAllByRole('link')).toHaveLength(1);
    fireEvent.click(screen.getByRole('radio', { name: 'TV' }));
    expect(screen.getByText('No series saved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
  });

  it('explains how to add the first title', async () => {
    vi.spyOn(api, 'watchlist').mockResolvedValue({ items: [] });
    wrap(<WatchlistScreen />);
    expect(await screen.findByText('Nothing saved yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Browse Discover' })).toBeInTheDocument();
  });
});

describe('WatchlistButton', () => {
  const details = { mediaType: 'movie', tmdbId: 550, inWatchlist: false } as TitleDetails;
  function Harness() {
    const title = useTitleQuery('movie', 550);
    return title.data ? <WatchlistButton title={title.data} /> : null;
  }

  it('saves and removes the title', async () => {
    const add = vi.spyOn(api, 'addToWatchlist').mockResolvedValue(item('movie', 550, '1999-10-15'));
    const remove = vi.spyOn(api, 'removeFromWatchlist').mockResolvedValue(undefined);
    wrap(<Harness />, details);
    fireEvent.click(screen.getByRole('button', { name: 'Add to Watchlist' }));
    const saved = await screen.findByRole('button', { name: 'Remove from Watchlist' });
    await waitFor(() => expect(add).toHaveBeenCalledWith('movie', 550));
    fireEvent.click(saved);
    await screen.findByRole('button', { name: 'Add to Watchlist' });
    await waitFor(() => expect(remove).toHaveBeenCalledWith('movie', 550));
  });

  it('goes back and says so when saving fails', async () => {
    vi.spyOn(api, 'title').mockResolvedValue(details);
    vi.spyOn(api, 'addToWatchlist').mockRejectedValue(
      new ApiError(503, 'upstream_unavailable', 'The provider is down'),
    );
    wrap(<Harness />, details);
    fireEvent.click(screen.getByRole('button', { name: 'Add to Watchlist' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The provider is down');
    expect(screen.getByRole('button', { name: 'Add to Watchlist' })).toBeInTheDocument();
  });
});
