import { type EpisodePointer, FOLLOWING_ACTIVE_DAYS, type LibraryItemSummary } from '@seen/shared';
import { formatRelativeDate, seasonAiring } from './format.js';

export interface HomeShelves {
  /** Series being watched: those with an episode to watch first, then those waiting for one to air. */
  continuing: LibraryItemSummary[];
  /** Series left at the end of a season that have another one, out now or premiering soon. */
  newSeasons: LibraryItemSummary[];
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/**
 * Sorts series into the two rows above the library grid, each series in one row at most. A series
 * dropped in the middle of a season gets no row: its new episodes are not news to someone who
 * stopped at S1 E2, and it stays in the grid.
 */
export function homeShelves(
  following: LibraryItemSummary[],
  releases: LibraryItemSummary[],
  today: string,
): HomeShelves {
  const shown = new Set(following.map((i) => i.id));
  const rest = releases.filter((i) => i.release && !shown.has(i.id));
  const active = (i: LibraryItemSummary) =>
    daysBetween(i.lastWatchedOn, today) <= FOLLOWING_ACTIVE_DAYS;
  const newSeason = (i: LibraryItemSummary) => {
    const next = i.progress?.exact ? i.progress.nextUp : null;
    if (next) return next.episodeNumber === 1 && next.seasonNumber > 1;
    const release = i.release?.kind === 'upcoming' ? i.release.episode : null;
    return release !== null && release.episodeNumber === 1 && release.seasonNumber > 1;
  };
  return {
    continuing: [...following, ...rest.filter(active)],
    newSeasons: rest.filter((i) => !active(i) && newSeason(i)),
  };
}

export interface SeasonsToWatch {
  /** "Season 2", or "Seasons 3–4" when more than one is waiting. */
  label: string;
  /** People's rating: of the season, or the average of the waiting ones by number of episodes. */
  rating: number | null;
  /** One line: "3 of 10 aired", "20 left", "30 left · S6 in 3 days" or "In 3 days · 10 episodes". */
  detail: string;
  /** The episode to open; null when nothing has aired yet. */
  next: EpisodePointer | null;
}

/** What waits for the owner in a series they left, from their next episode to the newest season. */
export function seasonsToWatch(item: LibraryItemSummary, today: string): SeasonsToWatch {
  const { progress, release } = item;
  // Only the first episode: a later one belongs to a season that is already out.
  const premiere =
    release?.kind === 'upcoming' && release.episode.episodeNumber === 1 ? release.episode : null;
  const when = premiere?.airDate ? formatRelativeDate(premiere.airDate, today) : null;
  const next = progress?.exact ? progress.nextUp : null;
  const seasons = progress?.seasons ?? [];

  if (!next) {
    const number = premiere?.seasonNumber ?? release?.episode.seasonNumber;
    const total = seasons.find((s) => s.seasonNumber === number)?.total ?? 0;
    const starts = when && when.charAt(0).toUpperCase() + when.slice(1);
    return {
      label: `Season ${number}`,
      rating: null,
      detail: [starts, total > 0 && seasonAiring(0, total)].filter(Boolean).join(' · '),
      next: null,
    };
  }

  const waiting = seasons.filter((s) => s.seasonNumber >= next.seasonNumber && s.aired > 0);
  const first = waiting[0];
  const last = waiting.at(-1);
  const left = `${progress?.behind ?? 0} left`;
  const rated = waiting.filter((s) => s.rating != null);
  const weight = rated.reduce((sum, s) => sum + s.aired, 0);
  let detail = left;
  if (premiere && when) detail = `${left} · S${premiere.seasonNumber} ${when}`;
  else if (first && first === last) detail = seasonAiring(first.aired, first.total);
  return {
    label:
      first && last && first !== last
        ? `Seasons ${first.seasonNumber}–${last.seasonNumber}`
        : `Season ${next.seasonNumber}`,
    rating:
      weight > 0 ? rated.reduce((sum, s) => sum + (s.rating ?? 0) * s.aired, 0) / weight : null,
    detail,
    next,
  };
}
