import {
  type DiscoverResponse,
  igdbImageUrl,
  mediaBackdropUrl,
  mediaPosterUrl,
  mediaTitleUrl,
  SEARCH_PAGE_SIZE,
  SearchQuerySchema,
  type SearchResponse,
  type SearchResult,
  type SeasonDetails,
  SeasonParamsSchema,
  type TitleDetails,
  TitleParamsSchema,
  tmdbLogoUrl,
  tmdbPersonUrl,
  tmdbPosterUrl,
  tmdbProfileUrl,
  tmdbStillUrl,
  toTmdbRating,
} from '@seen/shared';
import { Hono, type MiddlewareHandler } from 'hono';
import { ApiError } from '../errors.js';
import { type LibraryRepository, membershipKey } from '../services/library.js';
import {
  detailsFor,
  type MetadataProvider,
  type ProviderCompany,
  ProviderError,
  type ProviderPerson,
  type ProviderSearchPage,
  type ProviderSearchResult,
  releaseYear,
} from '../services/metadata/provider.js';
import type { WatchlistRepository } from '../services/watchlist.js';
import type { AppEnv } from '../types.js';
import { validate } from '../validate.js';

export interface SearchDeps {
  provider: MetadataProvider;
  library: LibraryRepository;
  watchlist: WatchlistRepository;
  requireAuth: MiddlewareHandler<AppEnv>;
}

export function mapProviderError(err: unknown): never {
  if (err instanceof ProviderError) {
    if (err.kind === 'not_found') throw ApiError.notFound('Title');
    throw new ApiError('upstream_unavailable', 'The metadata provider is currently unavailable');
  }
  throw err;
}

const toPerson = (p: ProviderPerson) => ({
  tmdbId: p.tmdbId,
  name: p.name,
  role: p.role,
  profileUrl: tmdbProfileUrl(p.profilePath),
  tmdbUrl: tmdbPersonUrl(p.tmdbId),
});

const toCompany = (c: ProviderCompany) => ({
  tmdbId: c.tmdbId,
  name: c.name,
  logoUrl: tmdbLogoUrl(c.logoPath),
});

/** IGDB companies and platforms carry image ids rather than TMDB paths. */
const toGameCompany = (c: ProviderCompany) => ({
  tmdbId: c.tmdbId,
  name: c.name,
  logoUrl: igdbImageUrl(c.logoPath, 't_cover_big'),
});

const byPopularity = (a: ProviderSearchResult, b: ProviderSearchResult) =>
  b.popularity - a.popularity;

/**
 * For `all`, each TMDB page of movies+tv (up to 40 results) is served as two API pages of 20,
 * so nothing is lost when merging the two upstream lists.
 */
async function combinedPage(provider: MetadataProvider, q: string, page: number) {
  const upstreamPage = Math.ceil(page / 2);
  const [movies, tv] = await Promise.all([
    provider.searchMovies(q, upstreamPage),
    provider.searchTv(q, upstreamPage),
  ]);
  const merged = [...movies.results, ...tv.results].sort(byPopularity);
  const firstHalf = page % 2 === 1;
  const slice = firstHalf
    ? merged.slice(0, SEARCH_PAGE_SIZE)
    : merged.slice(SEARCH_PAGE_SIZE, SEARCH_PAGE_SIZE * 2);
  const upstreamHasMore = movies.totalPages > upstreamPage || tv.totalPages > upstreamPage;
  const hasMore = firstHalf ? merged.length > SEARCH_PAGE_SIZE || upstreamHasMore : upstreamHasMore;
  return { results: slice, hasMore };
}

function singlePage(pageData: ProviderSearchPage) {
  return {
    results: pageData.results.slice().sort(byPopularity).slice(0, SEARCH_PAGE_SIZE),
    hasMore: pageData.totalPages > pageData.page,
  };
}

/** The owner's titles among a set of results. */
interface Membership {
  /** Library item id by `membershipKey`. */
  library: Map<string, string>;
  watchlist: Set<string>;
}

async function membershipOf(
  deps: Pick<SearchDeps, 'library' | 'watchlist'>,
  results: ProviderSearchResult[],
): Promise<Membership> {
  const [library, watchlist] = await Promise.all([
    deps.library.membership(results),
    deps.watchlist.membership(results),
  ]);
  return { library, watchlist };
}

function toSearchResult(r: ProviderSearchResult, membership: Membership): SearchResult {
  const key = membershipKey(r.mediaType, r.tmdbId);
  const itemId = membership.library.get(key) ?? null;
  return {
    tmdbId: r.tmdbId,
    mediaType: r.mediaType,
    title: r.title,
    originalTitle: r.originalTitle,
    releaseYear: releaseYear(r.releaseDate),
    posterUrl: mediaPosterUrl(r.mediaType, r.posterPath),
    overview: r.overview,
    popularity: r.popularity,
    tmdbRating: toTmdbRating(r.voteAverage, r.voteCount),
    inLibrary: itemId !== null,
    libraryItemId: itemId,
    inWatchlist: membership.watchlist.has(key),
  };
}

export function searchRoutes(deps: SearchDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.get('/search', deps.requireAuth, validate('query', SearchQuerySchema), async (c) => {
    const { q, type, page } = c.req.valid('query');
    let data: { results: ProviderSearchResult[]; hasMore: boolean };
    try {
      // `all` covers movies and series; games rank on a different scale and stay a search of their own.
      data =
        type === 'all'
          ? await combinedPage(deps.provider, q, page)
          : singlePage(
              await (type === 'movie'
                ? deps.provider.searchMovies(q, page)
                : type === 'tv'
                  ? deps.provider.searchTv(q, page)
                  : deps.provider.searchGames(q, page)),
            );
    } catch (err) {
      mapProviderError(err);
    }
    const membership = await membershipOf(deps, data.results);
    const results = data.results.map((r) => toSearchResult(r, membership));
    const body: SearchResponse = { results, page, hasMore: data.hasMore };
    return c.json(body, 200);
  });

  router.get('/discover', deps.requireAuth, async (c) => {
    let lists: [ProviderSearchResult[], ProviderSearchResult[], ProviderSearchResult[]];
    try {
      lists = await Promise.all([
        deps.provider.trendingAll('week'),
        deps.provider.popularMovies(),
        deps.provider.popularTv(),
      ]);
    } catch (err) {
      mapProviderError(err);
    }
    // Games are optional (no IGDB credentials) and a second upstream: their rows degrade to empty
    // instead of taking the whole screen down.
    const gameLists = await Promise.all([
      deps.provider.trendingGames().catch(() => [] as ProviderSearchResult[]),
      deps.provider.topGames().catch(() => [] as ProviderSearchResult[]),
    ]);
    const [trending, popularMovies, popularTv] = lists.map((l) =>
      l.slice(0, SEARCH_PAGE_SIZE),
    ) as typeof lists;
    const [trendingGames, topGames] = gameLists.map((l) =>
      l.slice(0, SEARCH_PAGE_SIZE),
    ) as typeof gameLists;
    const membership = await membershipOf(deps, [
      ...trending,
      ...popularMovies,
      ...popularTv,
      ...trendingGames,
      ...topGames,
    ]);
    const body: DiscoverResponse = {
      trending: trending.map((r) => toSearchResult(r, membership)),
      popularMovies: popularMovies.map((r) => toSearchResult(r, membership)),
      popularTv: popularTv.map((r) => toSearchResult(r, membership)),
      trendingGames: trendingGames.map((r) => toSearchResult(r, membership)),
      topGames: topGames.map((r) => toSearchResult(r, membership)),
    };
    return c.json(body, 200);
  });

  router.get(
    '/titles/tv/:tmdbId/seasons/:seasonNumber',
    deps.requireAuth,
    validate('param', SeasonParamsSchema),
    async (c) => {
      const { tmdbId, seasonNumber } = c.req.valid('param');
      let season: Awaited<ReturnType<MetadataProvider['tvSeason']>>;
      try {
        season = await deps.provider.tvSeason(tmdbId, seasonNumber);
      } catch (err) {
        mapProviderError(err);
      }
      const body: SeasonDetails = {
        tmdbId,
        seasonNumber: season.seasonNumber,
        name: season.name,
        overview: season.overview,
        airDate: season.airDate,
        posterUrl: tmdbPosterUrl(season.posterPath),
        episodeCount: season.episodes.length,
        rating: season.rating ?? null,
        episodes: season.episodes
          .slice()
          .sort((a, b) => a.episodeNumber - b.episodeNumber)
          .map((e) => ({
            episodeNumber: e.episodeNumber,
            name: e.name,
            overview: e.overview,
            airDate: e.airDate,
            runtimeMinutes: e.runtimeMinutes,
            stillUrl: tmdbStillUrl(e.stillPath),
            tmdbRating: toTmdbRating(e.voteAverage, e.voteCount),
          })),
      };
      return c.json(body, 200);
    },
  );

  router.get(
    '/titles/:mediaType/:tmdbId',
    deps.requireAuth,
    validate('param', TitleParamsSchema),
    async (c) => {
      const { mediaType, tmdbId } = c.req.valid('param');
      let details: Awaited<ReturnType<typeof detailsFor>>;
      try {
        details = await detailsFor(deps.provider, mediaType, tmdbId);
      } catch (err) {
        mapProviderError(err);
      }
      const [membership, saved] = await Promise.all([
        deps.library.membershipFor(mediaType, tmdbId),
        deps.watchlist.membership([{ mediaType, tmdbId }]),
      ]);
      const body: TitleDetails = {
        mediaType,
        tmdbId,
        title: details.title,
        originalTitle: details.originalTitle,
        releaseYear: releaseYear(details.releaseDate),
        releaseDate: details.releaseDate,
        overview: details.overview,
        posterUrl: mediaPosterUrl(mediaType, details.posterPath),
        backdropUrl: mediaBackdropUrl(mediaType, details.backdropPath),
        genres: details.genres,
        runtimeMinutes: details.runtimeMinutes,
        numberOfSeasons: details.numberOfSeasons,
        seasons: details.seasons,
        tmdbRating: toTmdbRating(details.voteAverage, details.voteCount),
        tmdbUrl: mediaTitleUrl(mediaType, tmdbId, details.externalUrl),
        status: details.status,
        lastEpisodeToAir: details.lastEpisodeToAir,
        nextEpisodeToAir: details.nextEpisodeToAir,
        cast: details.cast.map(toPerson),
        crew: details.crew.map(toPerson),
        networks: details.networks.map(toCompany),
        productionCompanies: details.productionCompanies.map(toCompany),
        platforms: details.platforms.map(toGameCompany),
        developers: details.developers.map(toGameCompany),
        publishers: details.publishers.map(toGameCompany),
        rating: membership.rating,
        inLibrary: membership.inLibrary,
        libraryItemId: membership.libraryItemId,
        inWatchlist: saved.size > 0,
      };
      return c.json(body, 200);
    },
  );

  return router;
}
