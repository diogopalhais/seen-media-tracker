import type { Episode, LibraryItemSummary } from '@seen/shared';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { seasonRating } from '../screens/SeasonScreen.js';
import { NewSeasonsShelf } from './NewSeasonsShelf.js';

const item = (over: object) =>
  ({
    id: '1',
    mediaType: 'tv',
    title: 'Show',
    posterUrl: null,
    tmdbRating: { average: 7.8, count: 900 },
    release: {
      kind: 'new_episode',
      episode: { seasonNumber: 2, episodeNumber: 3, name: '', airDate: '2026-12-15' },
    },
    progress: {
      exact: true,
      behind: 3,
      nextUp: { seasonNumber: 2, episodeNumber: 1 },
      seasons: [
        { seasonNumber: 1, aired: 8, total: 8, rating: 9 },
        { seasonNumber: 2, aired: 3, total: 10, rating: 7.2 },
      ],
    },
    ...over,
  }) as unknown as LibraryItemSummary;
const shelf = (i: LibraryItemSummary) =>
  render(
    <MemoryRouter>
      <NewSeasonsShelf items={[i]} today="2026-12-21" />
    </MemoryRouter>,
  );

const premiere = {
  kind: 'upcoming',
  episode: { seasonNumber: 4, episodeNumber: 1, name: '', airDate: '2026-12-24' },
};
const seasons = [
  { seasonNumber: 1, aired: 8, total: 8, rating: 9 },
  { seasonNumber: 2, aired: 10, total: 10, rating: 7 },
  { seasonNumber: 3, aired: 30, total: 30, rating: 8 },
  { seasonNumber: 4, aired: 0, total: 6, rating: null },
];
const behind = { exact: true, behind: 40, nextUp: { seasonNumber: 2, episodeNumber: 1 }, seasons };

describe('NewSeasonsShelf', () => {
  it('shows aired and total episodes and the rating of the season, not of the series', () => {
    shelf(item({}));
    expect(screen.getByText('Season 2')).toBeInTheDocument();
    expect(screen.getByText('3 of 10 aired')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'People’s rating 7.2 out of 10' })).toBeInTheDocument();
  });

  it('names every season that waits, with their average rating', () => {
    shelf(item({ progress: behind }));
    expect(screen.getByText('Seasons 2–3')).toBeInTheDocument();
    expect(screen.getByText('40 left')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /7\.8 out of 10/ })).toBeInTheDocument();
  });

  it('starts from the next episode when a later season is about to premiere', () => {
    shelf(item({ release: premiere, progress: behind }));
    expect(screen.getByText('Seasons 2–3')).toBeInTheDocument();
    expect(screen.getByText('40 left · S4 in 3 days')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/library/1/season/2?episode=1');
  });

  it('does not announce a later episode of a running season as a premiere', () => {
    const later = { ...premiere, episode: { ...premiere.episode, episodeNumber: 5 } };
    shelf(item({ release: later, progress: behind }));
    expect(screen.getByText('40 left')).toBeInTheDocument();
  });

  it('shows the size and start of the new season to someone who is caught up', () => {
    shelf(item({ release: premiere, progress: { exact: true, behind: 0, nextUp: null, seasons } }));
    expect(screen.getByText('Season 4')).toBeInTheDocument();
    expect(screen.getByText('In 3 days · 6 episodes')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/library/1');
  });
});

describe('seasonRating', () => {
  const episodes = [300, 100].map((count) => ({ tmdbRating: { average: 9, count } }) as Episode);

  it('shows the rating of the season with the votes of its episodes', () => {
    expect(seasonRating({ rating: 8, episodes })).toEqual({ average: 8, count: 400 });
    expect(seasonRating({ episodes })).toEqual({ average: null, count: 400 });
  });
});
