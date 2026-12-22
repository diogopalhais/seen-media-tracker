# Deployment

The API and its database run as a Docker Compose stack, and the web app is static files on Cloudflare. The steps below use [Coolify](https://coolify.io), but any host that runs Docker Compose works. Every variable is described in [Configuration](configuration.md).

## API + PostgreSQL on Coolify (Docker Compose)

`compose.yaml` at the repo root defines two services: `api` (built from `apps/api/Dockerfile`) and `db` (`postgres:17-alpine`, data on the `pgdata` volume, no published port).

1. In Coolify create a new **Application → Docker Compose** resource pointing at this repository (branch `main`, compose file `compose.yaml`).
2. Set the environment variables in Coolify (they are interpolated into the compose file):
   `POSTGRES_PASSWORD` (URL-safe, no `@ / : #`), `OWNER_PASSWORD_HASH` (the base64 line from `hash-password`; never the raw `$argon2id$` string), `TMDB_API_TOKEN`, `CORS_ORIGINS`, and optionally `POSTGRES_USER`, `POSTGRES_DB`, `TMDB_LANGUAGE`, `LOG_LEVEL`, the `VAPID_*` trio, `IGDB_CLIENT_ID` + `IGDB_CLIENT_SECRET` for games, and `STEAM_API_KEY` + `STEAM_ID` for the Steam sync. `DATABASE_URL` is assembled inside the compose file from the `db` service name; `TRUST_PROXY=1` is already set.
3. Attach the domain (e.g. `api.seen.<your-domain>`) to the `api` service on port `3000`. Coolify's Traefik proxy terminates TLS with Let's Encrypt.
4. Deploy. Migrations run on start under an advisory lock; `GET /health` returns `{"status":"ok"}` when the database is reachable.
5. Enable "deploy on push" (GitHub webhook) so `main` deploys automatically.

CI builds the image and validates the compose file on every push; it does not deploy.

Optional: proxy the API hostname through Cloudflare (orange cloud). The public feed sends `Cache-Control: public, max-age=300, stale-while-revalidate=600` and an `ETag`, so the edge absorbs traffic from your website.

## Web app on Cloudflare (Workers static assets, via Wrangler)

Cloudflare Pages is now part of Workers, so the web app ships as a Worker that serves `apps/web/dist` as static assets. `apps/web/wrangler.toml` declares the custom domain; `wrangler deploy` creates the DNS record and certificate for it.

In your own copy, first change `pattern` in `apps/web/wrangler.toml` to your domain, which must be in your Cloudflare account.

```bash
pnpm --filter @seen/web exec wrangler login          # browser login, once per machine
VITE_API_BASE_URL=https://api.seen.<your-domain> pnpm deploy:web
```

If a DNS record for the domain already exists (for example pointing at the API server), delete it in the Cloudflare dashboard first; Workers custom domains refuse to overwrite existing records.

**Continuous deploys**: `.github/workflows/deploy-web.yml` builds and publishes on every push to `main` that touches the web app or shared package. Until both secrets are set, the workflow skips the deploy and still reports success. Configure the repository once:

- Secrets: `CLOUDFLARE_API_TOKEN` (permissions: *Workers Scripts: Edit*, *Workers Routes: Edit*, *Zone: Read*, *Zone: DNS: Edit* on the zone), `CLOUDFLARE_ACCOUNT_ID`
- Variable: `VITE_API_BASE_URL` (e.g. `https://api.seen.<your-domain>`)

Deep links fall back to `index.html` through `not_found_handling = "single-page-application"` in `wrangler.toml`, and the build emits `_headers` (CSP, security headers, `no-cache` for `index.html`/`sw.js`/manifest, immutable caching for hashed assets), which Workers static assets honour. The Worker also answers on `https://seen.<account>.workers.dev`, but the API only allows the custom domain origin, so use the custom domain for real sessions. `CORS_ORIGINS` on the API must include `https://seen.<your-domain>`.

## New-episode notifications (Web Push)

With the `VAPID_*` variables set, the API runs an hourly notifier that refreshes running series and sends one push per newly aired, unwatched episode to every device that turned on **Settings → Notifications → New episodes**. On iPhone the app must be installed to the Home Screen first. Run a single API replica: two instances would each announce. "Send a test notification" in Settings verifies the whole path.

## Rollback

- **API**: Coolify → the application → Deployments → redeploy a previous successful deployment. Migrations are forward-only; take a dump first (below) before deploying a release that includes a migration.
- **Web**: Cloudflare dashboard → Workers & Pages → `seen` → Deployments → roll back to the previous version (or `wrangler rollback`).

## Backups (PostgreSQL)

The whole library is in the `pgdata` volume. Take a logical dump regularly and ship it off the server:

```bash
# On the server (container name from `docker ps`, e.g. seen-db-1)
docker exec -t <db-container> pg_dump -U seen -d seen --format=custom > seen-$(date +%F).dump

# Restore into an empty database
docker exec -i <db-container> pg_restore -U seen -d seen --clean --if-exists < seen-2026-09-11.dump
```

Schedule the dump (cron on the host, or Coolify's Scheduled Tasks on the `db` service) and copy the file to object storage (Cloudflare R2, Hetzner Storage Box) with `rclone`. Test one restore into a scratch database before relying on it.
