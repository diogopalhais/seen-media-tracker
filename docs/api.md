# API

## Public feed for your website

Unauthenticated, CORS-open (`Access-Control-Allow-Origin: *`), cached for 5 minutes, rate limited to 60 requests/minute per IP. Version 1 only ever **adds** fields.

```
GET https://api.seen.<your-domain>/api/v1/public/recent?limit=10     # limit: 1..50, default 10
GET https://api.seen.<your-domain>/api/v1/public/recent?type=movie   # type: all (default) | movie | tv | game
```

```json
{
  "items": [
    {
      "mediaType": "tv",
      "title": "Severance",
      "year": 2022,
      "posterUrl": "https://image.tmdb.org/t/p/w342/....jpg",
      "rating": 9,
      "watchedOn": "2026-09-03",
      "season": 2,
      "episode": 9,
      "tmdbUrl": "https://www.themoviedb.org/tv/95396"
    }
  ],
  "generatedAt": "2026-09-11T10:15:30.000Z"
}
```

Each title appears once, described by its most recent event. `rating` is your whole-number score 1–10 or `null`; `season` and `episode` are TV only, and `episode` is set when the latest event was an episode tick (otherwise the log's season, or `null` for a whole-series log); `posterUrl` may be `null`. For a game, `tmdbUrl` is its IGDB page. Ratings, notes and everything else stay private.

Minimal embed:

```html
<ul id="seen"></ul>
<script type="module">
  const res = await fetch('https://api.seen.example.com/api/v1/public/recent?limit=6');
  const { items } = await res.json();
  document.getElementById('seen').innerHTML = items
    .map(
      (i) => `<li>
        <a href="${i.tmdbUrl}" rel="noopener">${i.posterUrl ? `<img src="${i.posterUrl}" alt="" width="92" loading="lazy">` : ''}
        ${i.title}${i.year ? ` (${i.year})` : ''}</a>
        ${i.rating ? ` · ${i.rating}/10` : ''} · ${i.watchedOn}
      </li>`,
    )
    .join('');
</script>
```

TMDB terms require attribution wherever their images or data appear: *"This product uses the TMDB API but is not endorsed or certified by TMDB."*

## What is public and what is not

- The repository contains no secrets: only `.env.example` files are tracked, and the CI checks use none. The TMDB token, the owner password hash, database password and VAPID keys live only in the deployment environment.
- The only unauthenticated endpoints are `/health` and the public feed above. The feed exposes title, year, poster, your rating, the date and the season or episode of the latest event, and a link to the title on TMDB or IGDB, nothing else. Everything private requires the owner session.
- Sessions are opaque random tokens stored hashed; login is rate limited per IP; the web app ships a strict Content Security Policy.

## API overview

All routes are under `/api/v1`; errors are `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/login` | – | `{ password }` → `{ token, expiresAt }` (5 failures / 15 min per IP) |
| POST | `/auth/logout` | Bearer | Revoke the current session |
| GET | `/auth/session` | Bearer | `{ authenticated: true, expiresAt }` |
| GET | `/search?q=&type=all\|movie\|tv\|game&page=` | Bearer | Search in TMDB and IGDB with library and watchlist flags |
| GET | `/titles/:mediaType/:tmdbId` | Bearer | Title details: seasons, cast and crew, networks and studios, status, last/next episode; for `game` the id is IGDB's, with platforms, developers and publishers |
| GET | `/titles/tv/:tmdbId/seasons/:seasonNumber` | Bearer | One season with its episodes, air dates and ratings |
| GET | `/discover` | Bearer | Trending titles, popular movies and series, trending and top games |
| POST | `/watches` | Bearer | Log a watch `{ mediaType, tmdbId, watchedOn, rating?, season?, note? }` |
| PATCH | `/watches/:id` | Bearer | Edit a watch (`null` clears rating/season/note) |
| DELETE | `/watches/:id` | Bearer | Delete a watch (removes the title when it was the last one) |
| PUT | `/watches/episodes` | Bearer | Mark or unmark episodes `{ tmdbId, episodes: [{ seasonNumber, episodeNumber }], watched, watchedOn? }`; episodes that have not aired are rejected |
| GET | `/library?type=&sort=recent\|title\|rating&cursor=&limit=` | Bearer | Library grid data; `games=exclude` omits games |
| GET | `/library/:id` | Bearer | Item with full history |
| GET | `/library/releases` | Bearer | Series with a new unwatched episode (last 30 days) or an upcoming one (next 14 days), muted series excluded; refreshes stale snapshots of running series first |
| GET | `/library/following` | Bearer | Followed series watched in the last 180 days that have a next aired episode; most recent activity or new episode first |
| PATCH | `/library/:id` | Bearer | Follow or mute a series `{ muted }`: muted series get no release alerts and no notifications |
| GET | `/watchlist` | Bearer | Titles saved for later, last added first. A title with a log, an episode tick or play time is left out, and returns if that activity is deleted |
| PUT | `/watchlist/:mediaType/:tmdbId` | Bearer | Save a title; idempotent, rejected when it is already in the library |
| DELETE | `/watchlist/:mediaType/:tmdbId` | Bearer | Remove a saved title; idempotent |
| GET | `/wrapped/:year` | Bearer | One year in numbers: totals, titles per month, favourites, series liked most (by rating, and by how soon each episode was watched after it aired), most watched and played, genres, streak, habits. Steam's total from before the first sync counts in the year the game was last played |
| GET | `/steam/status` | Bearer | Steam account name, what is playing now, how many played games are linked, last sync |
| POST | `/steam/sync` | Bearer | Record play time since the last sync as play sessions; a game seen for the first time brings its whole total, dated on its last-played day |
| POST | `/steam/import` | Bearer | Ask IGDB again about played games it did not know and record any hours still missing; idempotent |
| POST | `/import/trakt` | Bearer | Import records from a Trakt export; idempotent |
| GET | `/push/config` | Bearer | Whether Web Push is configured, and the VAPID public key |
| PUT / DELETE | `/push/subscriptions` | Bearer | Register or remove this device's push subscription |
| POST | `/push/test` | Bearer | Send a test notification to every registered device |
| GET | `/public/recent?limit=&type=all\|movie\|tv\|game` | – | Public feed, optionally one type only |
| GET | `/health` (root) | – | `ok` / `degraded` |

Sessions are opaque 32-byte tokens, stored hashed, valid 30 days, sent as `Authorization: Bearer`.
