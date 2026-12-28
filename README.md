# Seen

<a href="https://github.com/diogopalhais/seen-media-tracker/actions/workflows/ci.yml"><img alt="CI status" src="https://shieldcn.dev/github/ci/diogopalhais/seen-media-tracker.svg?workflow=ci.yml&variant=secondary&mode=dark"></a> <a href="https://github.com/diogopalhais/seen-media-tracker/commits/main"><img alt="Last commit" src="https://shieldcn.dev/github/last-commit/diogopalhais/seen-media-tracker.svg?variant=secondary&mode=dark"></a> <a href="docs/deployment.md"><img alt="Self-hosted with Docker" src="https://shieldcn.dev/badge/self--hosted-Docker.svg?variant=branded&brand=docker&mode=dark"></a>

A personal tracker for the movies, series and games you have seen or played. It remembers which episode comes next, tells you when a new one airs, and gives your own website a public "recently watched" feed.

It is for one person: one owner, one password, no accounts. You host it yourself and install it on your phone from the browser.

<table>
  <tr>
    <td><img src="docs/screenshots/library.jpg" width="200" alt="Library with the next episode to continue and everything seen"></td>
    <td><img src="docs/screenshots/title.jpg" width="200" alt="Series page with a button to continue at season 2, episode 5"></td>
    <td><img src="docs/screenshots/season.jpg" width="200" alt="Season page with its rating, progress and watched episodes"></td>
    <td><img src="docs/screenshots/discover.jpg" width="200" alt="Discover page with trending titles and popular movies"></td>
  </tr>
</table>

## Features

- **Continue watching:** the next episode of each series you follow, with one tap to mark it watched.
- **New seasons:** series you finished that have another season out, or one that starts within two weeks.
- **Watchlist:** save movies, series and games for later. A title leaves the list when you log it or start it.
- **Log and rate:** a date, a rating out of 10 and a private note for each watch, including rewatches.
- **Discover and search:** trending and popular titles, with a mark on those already in your library.
- **Yearly wrapped:** your year in numbers, with stamps for your habits and a set of pictures to share on Instagram or X.
- **Notifications:** one push message for each new episode, on every device where you turn them on.
- **Games (optional):** search and log games, and sync your play time from Steam.
- **Trakt import:** bring your history and ratings from a Trakt export. You can run it again without duplicates.
- **Works offline:** the installed app shows your last loaded library without a connection.

## Run it locally

You need Node 22, pnpm 10, Docker, and a free [TMDB API read access token](https://www.themoviedb.org/settings/api).

```bash
git clone https://github.com/diogopalhais/seen-media-tracker.git
cd seen-media-tracker
pnpm install
pnpm db:up                                 # PostgreSQL on port 5434
cp apps/api/.env.example apps/api/.env
pnpm --filter @seen/api hash-password      # asks for a password, prints its hash
```

In `apps/api/.env`, set `OWNER_PASSWORD_HASH` to the base64 line it prints, and `TMDB_API_TOKEN` to your token. Then start both apps, each in its own terminal:

```bash
pnpm dev:api    # http://localhost:3000, creates the tables on start
pnpm dev:web    # http://localhost:5173
```

Open <http://localhost:5173> and log in with your password.

## Use the feed on your website

The feed needs no login and works from any site:

```bash
curl "http://localhost:3000/api/v1/public/recent?limit=5&type=movie"
```

It returns the title, year, poster, your rating and the date. [The API page](docs/api.md#public-feed-for-your-website) has the full format and an HTML example.

## Documentation

- [Configuration](docs/configuration.md): every setting, including games, Steam and notifications
- [Deployment](docs/deployment.md): the API with Docker Compose, the web app on Cloudflare, rollback and backups
- [API](docs/api.md): the public feed, what is public, and all endpoints

## Development

- `apps/web`: React 19, Vite and Tailwind CSS v4, installable as a PWA
- `apps/api`: Hono, Drizzle ORM and PostgreSQL 17
- `packages/shared`: Zod schemas and types that both use
- `openspec/changes`: the proposal, design and tasks behind each larger change

Before you push, run the checks that CI runs:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

- After you edit `apps/api/src/db/schema.ts`, run `pnpm --filter @seen/api db:generate` to create the migration.
- After you upgrade from a version without season ratings, run `pnpm --filter @seen/api backfill-seasons` once to fill them in for every series.

## Credits

Movie and series data and images come from [TMDB](https://www.themoviedb.org), and game data from [IGDB](https://www.igdb.com). This product uses the TMDB API but is not endorsed or certified by TMDB.
