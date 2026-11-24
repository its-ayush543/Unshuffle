# Unshuffle

Your Spotify Liked Songs, unshuffled into a playlist for every mood.

Sign in with Spotify, and Unshuffle suggests vibe playlists (late-night drive, gym mode, rainy day…) built from your own liked songs. Keep the ones you like and they're saved to your Spotify library.

## Status

- [x] Sign in with Spotify (OAuth, tokens in httpOnly cookies, auto-refresh)
- [x] Fetch and list all Liked Songs
- [x] Tag each song's vibe (Last.fm tags + Claude), cached in `.cache/` so each song is labelled once
- [x] Group songs into suggested vibe playlists (16 vibes, min 8 songs each)
- [x] Review, rename, remove songs, and save chosen playlists to Spotify
- [ ] Swap the `.cache/` JSON files for a real database before deploying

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

## Project layout

| Path | What it does |
| --- | --- |
| `src/lib/spotify.ts` | Spotify token exchange and Web API calls |
| `src/lib/session.ts` | Reads and writes the login cookies |
| `src/app/api/auth/*` | `login`, `callback`, `refresh`, `logout` routes |
| `src/app/page.tsx` | Landing page |
| `src/app/library/page.tsx` | Signed-in page |
| `src/app/library/unshuffler.tsx` | Progress bar, playlist cards, save button |
| `src/app/api/analyze/route.ts` | Fetches songs → Last.fm tags → Claude labels → suggestions (streams progress) |
| `src/app/api/playlists/route.ts` | Saves one chosen playlist to Spotify |
| `src/lib/vibes.ts` | The vibe list and the Claude labelling call |
| `src/lib/lastfm.ts` | Last.fm tag lookups |
| `src/lib/playlists.ts` | Groups labelled songs into playlists |
