# Configuration

Set the API variables in `apps/api/.env` for local development, and in your host's settings for production.

## API environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgres://user:password@host:5432/db` |
| `OWNER_PASSWORD_HASH` | yes | From `pnpm --filter @seen/api hash-password`. Use the **base64 line** it prints: the raw `$argon2id$…` form is corrupted by `$` interpolation in Docker Compose, Coolify and shells. |
| `TMDB_API_TOKEN` | yes | TMDB v4 read access token (kept server-side only) |
| `CORS_ORIGINS` | yes | Comma-separated web app origins, e.g. `https://seen.example.com` |
| `TRUST_PROXY` | no (`0`) | Set `1` behind Coolify/Traefik so `X-Forwarded-For` is trusted for rate limiting |
| `TMDB_LANGUAGE` | no (`en-US`) | Language for titles and overviews |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | no (both or none) | Enable video games via [IGDB](https://api-docs.igdb.com/): register an application in the [Twitch developer console](https://dev.twitch.tv/console) (Confidential client) and copy its Client ID and a Client Secret. The API exchanges them for a token itself. Without them the web app hides everything game related. |
| `PORT` | no (`3000`) | Listen port |
| `LOG_LEVEL` | no (`info`) | pino level |
| `STEAM_API_KEY`, `STEAM_ID` | no (both or none) | Sync your Steam play time into the library (needs IGDB for the game catalogue). Register a key at [steamcommunity.com/dev/apikey](https://steamcommunity.com/dev/apikey) (any domain, `localhost` is fine) and use your 17-digit SteamID64. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | no (all three or none) | Enable Web Push new-episode notifications. Generate keys with `pnpm --filter @seen/api vapid`; the subject is `mailto:you@example.com` or your site URL. Treat the private key as a secret and back it up: rotating it silently disables every device until it re-enables notifications. |
| `MIGRATIONS_DIR` | no | Override the migrations folder location |

The API refuses to start with a clear message if any required variable is missing or malformed.

## Web build variable

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Public API origin, e.g. `https://api.seen.example.com`. Also baked into the Content Security Policy and the service worker caching rule. |
