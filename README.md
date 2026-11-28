# Unshuffle

Your Spotify Liked Songs, unshuffled into a playlist for every mood.

Sign in with Spotify, and Unshuffle suggests vibe playlists (late-night drive, gym mode, rainy day…) built from your own liked songs. Keep the ones you like and they're saved to your Spotify library.

## Status

- [x] Sign in with Spotify (OAuth, tokens in httpOnly cookies, auto-refresh)
- [x] Fetch and list all Liked Songs
- [x] Tag each song's vibe (Last.fm tags + AI), cached so each song is labelled once
- [x] Group songs into suggested vibe playlists (23 vibes, min 8 songs each)
- [x] Review, rename, remove songs, and save chosen playlists to Spotify
- [x] Upstash Redis cache when deployed (JSON files in `.cache/` locally)

## Setup

1. **Create a Spotify app** at <https://developer.spotify.com/dashboard>
   - Redirect URI: `http://127.0.0.1:3000/api/auth/callback` (Spotify requires `127.0.0.1`, not `localhost`)
   - API: tick **Web API**
   - Under **User Management**, add the email of every Spotify account that will log in (development mode only allows listed users)
2. **Add your keys:** copy `.env.example` to `.env.local` and fill in:
   - the Spotify Client ID and Client Secret
   - `GROQ_API_KEY`, free from <https://console.groq.com/keys>. This AI labels each song's vibe. Gemini or Claude keys also work; see `.env.example`.
   - `LASTFM_API_KEY` (optional, free) from <https://www.last.fm/api/account/create>. Listener tags make the labels more accurate.
3. **Run it:**
   ```bash
   npm install
   npm run dev
   ```
   Open <http://127.0.0.1:3000>.

## Deploying to Vercel

1. **Create a free Redis database** at <https://console.upstash.com> (or from the Vercel project's **Storage** tab → Upstash). Copy its REST URL and token.
2. *(Optional)* Put them in `.env.local` and run `npm run upload-cache` to copy the labels you've already made locally, so they aren't redone.
3. **Import the repo** at <https://vercel.com/new> and add these environment variables: `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `GROQ_API_KEY`, `LASTFM_API_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `APP_URL` set to the site address (e.g. `https://unshuffle.vercel.app`).
4. **In the Spotify dashboard**, add `<APP_URL>/api/auth/callback` as a Redirect URI, and add the email of everyone who will log in under **User Management**.

## Project layout

| Path | What it does |
| --- | --- |
| `src/lib/spotify.ts` | Spotify token exchange and Web API calls |
| `src/lib/session.ts` | Reads and writes the login cookies |
| `src/app/api/auth/*` | `login`, `callback`, `refresh`, `logout` routes |
| `src/app/page.tsx` | Landing page |
| `src/app/library/page.tsx` | Signed-in page |
| `src/app/library/unshuffler.tsx` | Progress bar, playlist cards, save button |
| `src/app/api/analyze/route.ts` | Fetches songs → Last.fm tags → AI labels → suggestions (streams progress) |
| `src/app/api/playlists/route.ts` | Saves one chosen playlist to Spotify |
| `src/lib/vibes.ts` | The vibe list and the AI labelling calls (Groq, Gemini, Claude) |
| `src/lib/cache.ts` | Label cache: Upstash Redis when configured, else `.cache/` files |
| `src/lib/lastfm.ts` | Last.fm tag lookups |
| `src/lib/playlists.ts` | Groups labelled songs into playlists |
