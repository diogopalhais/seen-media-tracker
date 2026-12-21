import type { LibraryItemSummary } from '@seen/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../lib/api.js';
import { ContinueShelf } from './ContinueShelf.js';
import { Toaster } from './ui/Toaster.js';

const TODAY = '2026-09-22';
const show = (id: string, title: string, over: Partial<LibraryItemSummary> = {}) =>
  ({
    id,
    mediaType: 'tv',
    tmdbId: Number(id),
    title,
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
    progress: {
      status: 'behind',
      aired: 18,
      total: 19,
      behind: 3,
      exact: true,
      nextUp: { seasonNumber: 2, episodeNumber: 7 },
    },
    muted: false,
    ...over,
  }) as LibraryItemSummary;

const ui = (items: LibraryItemSummary[]) => (
  <MemoryRouter>
    <ContinueShelf items={items} updatedAt={1} today={TODAY} />
    <Toaster />
  </MemoryRouter>
);
const setup = (items: LibraryItemSummary[]) => {
  const client = new QueryClient();
  return render(ui(items), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
};

describe('ContinueShelf', () => {
  it('links each card to its next episode', () => {
    setup([show('1', 'Severance')]);
    expect(screen.getByRole('link', { name: 'Continue Severance, S2 E7' })).toHaveAttribute(
      'href',
      '/library/1/season/2?episode=7',
    );
    expect(screen.getByText('3 left')).toBeInTheDocument();
  });

  it('marks once on a double tap, confirms, and undoes the same episode', async () => {
    const user = userEvent.setup();
    const put = vi
      .spyOn(api, 'setEpisodesWatched')
      .mockResolvedValue({ item: { id: '1' }, episodeWatches: [] } as never);
    setup([show('1', 'Severance')]);
    await user.dblClick(screen.getByRole('button', { name: 'Mark Severance S2 E7 watched' }));
    expect(screen.getByRole('status')).toHaveTextContent('S2 E7 watched · Severance');
    expect(put).toHaveBeenCalledTimes(1);
    expect(put.mock.calls[0]?.[0]).toMatchObject({
      tmdbId: 1,
      watched: true,
      episodes: [{ seasonNumber: 2, episodeNumber: 7 }],
    });
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
    expect(put.mock.calls[1]?.[0]).toMatchObject({
      watched: false,
      episodes: [{ seasonNumber: 2, episodeNumber: 7 }],
    });
  });

  it('says so when the server refuses', async () => {
    vi.spyOn(api, 'setEpisodesWatched').mockRejectedValue(
      new ApiError(0, 'network_error', 'Couldn’t reach Seen.'),
    );
    setup([show('1', 'Severance')]);
    await userEvent.setup().click(screen.getByRole('button', { name: /^Mark Severance/ }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Couldn’t reach Seen.'),
    );
  });

  it('keeps cards in place when activity reorders the list', () => {
    const a = show('1', 'Alpha');
    const b = show('2', 'Beta');
    const view = setup([a, b]);
    view.rerender(ui([b, a]));
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('aria-label'))).toEqual([
      'Continue Alpha, S2 E7',
      'Continue Beta, S2 E7',
    ]);
  });

  it('keeps a caught-up series, with its air date and no tick', () => {
    setup([
      show('1', 'Alpha', {
        release: {
          kind: 'upcoming',
          episode: { seasonNumber: 2, episodeNumber: 9, name: '', airDate: '2026-09-25' },
        },
        progress: {
          status: 'up_to_date',
          aired: 18,
          total: 19,
          behind: 0,
          exact: true,
          nextUp: null,
        },
      }),
    ]);
    expect(screen.getByText('S2 E9')).toBeInTheDocument();
    expect(screen.getByText('Airs in 3 days')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mark/ })).toBeNull();
  });

  it('opens the series and offers no tick when the next episode is a guess', () => {
    const base = show('1', 'Alpha');
    setup([show('1', 'Alpha', { progress: { ...base.progress, exact: false } as never })]);
    expect(screen.getByRole('link', { name: 'Continue Alpha' })).toHaveAttribute(
      'href',
      '/library/1',
    );
    expect(screen.queryByRole('button', { name: /^Mark/ })).toBeNull();
  });
});
