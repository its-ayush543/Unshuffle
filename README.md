# Unshuffle

**Your Spotify Liked Songs, unshuffled into a playlist for every mood.**

Unshuffle reads your Liked Songs, works out the *vibe* of every track, and suggests playlists like
"3am overthinking club", "gym arc unlocked" or "monsoon + window seat". Keep the ones you love, tweak them,
and save them straight to your Spotify account.

🔗 **Live:** <https://unshuffle-devx.vercel.app>
🎧 **Try the demo, no login needed:** <https://unshuffle-devx.vercel.app/demo>

> Spotify only lets approved accounts sign in to apps in development mode, so the demo runs the full experience on a
> real library of 300 labelled Liked Songs.

## Features

- **Sign in with Spotify.** OAuth, tokens kept in httpOnly cookies, refreshed automatically.
- **Vibe labelling.** Each song gets up to 3 of 23 vibes, plus energy, mood and language. The AI is guided by Last.fm listener tags.
- **Playlist suggestions.** Songs are grouped by vibe. A playlist needs at least 8 songs, and songs are ordered from best fit and calm to intense.
- **Review before saving.** Pick playlists, rename them, remove songs, then save. Nothing is written to Spotify until you choose to save.
- **Live progress.** The analysis streams progress to the browser while album covers shuffle into piles.
- **Fast repeat visits.** Each song is labelled once, ever. The labels are cached and shared, so later runs only label new songs.
- **Landing page.** Album covers from real Liked Songs drift in the background, a random set on every reload.
- **No-login demo** at `/demo`, built for recruiters and anyone without an approved Spotify account.

### The vibes

Named for young, mostly desi listeners. Vibes, not genres:

> 3am overthinking club · crying in the metro · situationship soundtrack · delulu is the solulu · baraat ready ·
> dance like no one's filming · volume 100, neighbours 0 · gym arc unlocked · main character walk · villain era ·
> windows down, bass up · road trip, aux fights included · do not disturb, just vibing · monsoon + window seat ·
> mummy papa's era bangers · sufi at 2am · exam season survival · slowed + reverb feelings ·
> lights off, phone face down · happy for no reason · healing era · goa plan that actually happened ·
> unplugged and a little emotional

## How it works

```mermaid
flowchart LR
  A[Spotify<br/>Liked Songs] --> B{Already<br/>labelled?}
  B -- yes --> F[Label cache<br/>Upstash Redis]
  B -- no --> C[Last.fm<br/>listener tags]
  C --> D[AI vibe labels<br/>Groq gpt-oss]
  D --> F
  F --> E[Group into<br/>vibe playlists]
  E --> G[Review & edit]
  G --> H[Save to Spotify]
```

1. `POST /api/analyze` fetches every Liked Song (50 per request) and streams newline-delimited JSON progress events to the browser.
2. Songs that are already labelled come straight from the cache. New songs get Last.fm track tags, falling back to artist tags.
3. The new songs are sent to the AI in batches, and the labels it returns are checked against the vibe list before they're cached.
4. Playlists are built with a pure function (`suggestPlaylists`) and saved privately using Spotify's playlist endpoints.

### Engineering highlights

- **Free-tier AI that's still fast.** Groq runs two models (`gpt-oss-120b` and `gpt-oss-20b`) in parallel. Each batch is sized to the
  remaining token budget, which is read from the `x-ratelimit-*` response headers, so requests rarely hit a 429.
  A song the model skips gets one retry in the same run. A cold run of 686 songs takes about 3 minutes.
- **Provider fallback.** Groq is used first, then Gemini, then Claude, depending on which key is set.
- **Each song is labelled once, ever.** A shared label cache (Upstash Redis when deployed, JSON files locally) means returning users,
  and new users with overlapping taste, mostly skip the AI step entirely.
- **Streaming UI.** Progress streams from a Route Handler running on Node.js, which stays within Vercel's 300s function limit.
- **Demo without credentials.** `/api/demo` replays the same event stream from a saved snapshot, so the demo calls no outside service.
  There are no rate limits, no cost, and nothing to break.
- **Modern Next.js.** App Router with Cache Components and Partial Prerendering. The landing page shell is static, and the randomised
  covers stream in per request.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Groq / Gemini / Claude SDKs · Last.fm API ·
Spotify Web API · Upstash Redis · Vercel

## Run it locally

1. **Create a Spotify app** at <https://developer.spotify.com/dashboard>:
   - Redirect URI: `http://127.0.0.1:3000/api/auth/callback` (Spotify requires `127.0.0.1`, not `localhost`)
   - API: tick **Web API**
   - Under **User Management**, add the email of every Spotify account that will log in (development mode only allows listed users)
2. **Add your keys:** copy `.env.example` to `.env.local` and fill in:
   - the Spotify Client ID and Client Secret
   - `GROQ_API_KEY`, free from <https://console.groq.com/keys>. This AI labels each song's vibe. Gemini or Claude keys also work; see `.env.example`.
   - `LASTFM_API_KEY` (optional, free) from <https://www.last.fm/api/account/create>. Listener tags make the labels noticeably more accurate.
3. **Run it:**
   ```bash
   npm install
   npm run dev
   ```
   Open <http://127.0.0.1:3000>. Without Redis settings, the cache is kept in `.cache/`.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on `127.0.0.1:3000` |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run upload-cache` | Copies the local `.cache/` labels into Redis (uses the settings in `.env.local`) |
| `npm run demo-snapshot` | Rebuilds `src/data/demo-library.json`: 300 labelled songs, chosen so every vibe is covered |

## Deploying to Vercel

1. **Import the repo** at <https://vercel.com/new>.
2. **Add Redis:** add **Upstash for Redis** from the Vercel Marketplace (or run `vercel integration add upstash/upstash-kv`) and
   connect it to the project. This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`. `UPSTASH_REDIS_REST_*` from Upstash's own
   console also work.
3. **Add environment variables:** `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, `GROQ_API_KEY`, `LASTFM_API_KEY`, and `APP_URL`
   set to your site address (for example `https://your-app.vercel.app`).
4. **In the Spotify dashboard:** add `<APP_URL>/api/auth/callback` as a Redirect URI, and add everyone who will log in under **User Management**.
5. *(Optional)* Run `vercel env pull .env.local`, then `npm run upload-cache`, so labels you made locally aren't redone.

## Project layout

| Path | What it does |
| --- | --- |
| `src/app/page.tsx` | Landing page |
| `src/app/floating-covers.tsx` | Random album covers wandering behind the landing page hero |
| `src/app/library/page.tsx` | Signed-in page |
| `src/app/library/unshuffler.tsx` | Analysis flow: progress, playlist cards, editing, saving (also used by the demo) |
| `src/app/library/sorting-covers.tsx` | Covers shuffling into piles while the analysis runs |
| `src/app/demo/page.tsx` | No-login demo |
| `src/app/api/auth/*` | `login`, `callback`, `refresh`, `logout` routes |
| `src/app/api/analyze/route.ts` | Songs → Last.fm tags → AI labels → suggestions (streams progress) |
| `src/app/api/demo/route.ts` | Same event stream, from the demo snapshot |
| `src/app/api/playlists/route.ts` | Saves one chosen playlist to Spotify |
| `src/lib/spotify.ts` | Spotify token exchange and Web API calls |
| `src/lib/session.ts` | Reads and writes the login cookies |
| `src/lib/vibes.ts` | The vibe list and the AI labelling (Groq, Gemini, Claude) |
| `src/lib/lastfm.ts` | Last.fm tag lookups |
| `src/lib/playlists.ts` | Groups labelled songs into playlists |
| `src/lib/cache.ts` | Label cache: Upstash Redis when configured, otherwise `.cache/` files |
| `src/data/demo-library.json` | Demo snapshot |
| `public/covers/` | 60 album covers used for the landing page and the animation |

## Limits

- Spotify apps in development mode only allow listed accounts to sign in (hence the demo).
- One shared free-tier Groq key serves every user, so a very large first-time library can take a few minutes.
