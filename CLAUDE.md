@AGENTS.md

# Unshuffle: project spec

Read this first in every new session. Keep it up to date when something here changes.
Setup steps and the file-by-file layout are in `README.md`; this file covers what the README doesn't:
goals, decisions, current state and how to work on the project.

## What it is

A web app that turns a person's Spotify **Liked Songs** into **vibe playlists**. You sign in with Spotify,
it labels every liked song with listening vibes (Last.fm listener tags + AI), suggests playlists such as
"3am overthinking club", "gym arc unlocked" or "monsoon + window seat", and you pick which ones to save
to your Spotify account.

- **Audience:** young, mostly desi listeners (Hindi, Punjabi, Haryanvi, Urdu, English and more).
- **Purpose:** the owner's portfolio/resume project, so it should look polished and feel non-generic.
- **Live:** https://unshuffle-devx.vercel.app
- **Repo:** https://github.com/its-ayush543/Unshuffle (public since 2026-11-29, branch `main`; pushing to `main` deploys to production).

## Product decisions (don't undo these without asking)

- **Vibe-based, not genre-based.** The owner chose this explicitly.
- **Free AI only.** Groq is the main provider (free tier). Gemini is the free fallback. Claude is supported in code but paid and unused.
- **23 vibes** with youth/desi-style names, defined in `VIBES` in `src/lib/vibes.ts`. A playlist needs at least 8 songs (`MIN_PLAYLIST_SIZE`).
- **Read-only until the user acts:** nothing is saved to Spotify until the user picks a playlist. Saved playlists are private.
- **Each song is labelled once, ever.** Labels are cached and shared across all users, so repeat visits only label new songs.

## How it works

1. **Sign-in:** Spotify OAuth (`src/app/api/auth/*`). Tokens live in httpOnly cookies and refresh automatically (`src/lib/session.ts`).
2. **Analyse** (`POST /api/analyze`, streams NDJSON progress events, `maxDuration` 300s):
   fetch all Liked Songs → take cached labels → Last.fm tags for new songs → AI labels for new songs → group into playlists.
3. **AI labelling** (`src/lib/vibes.ts`, `labelAll`): Groq runs `openai/gpt-oss-120b` and `openai/gpt-oss-20b` in parallel,
   uses `json_object` mode, and sizes batches to the token budget (8–45 songs). It paces itself on the `x-ratelimit-*` response headers.
   Override the models with `GROQ_MODEL` / `GEMINI_MODEL`. The first full run of 686 songs took about 197s, close to the free-tier ceiling.
4. **Save:** `POST /api/playlists` creates a private playlist using Spotify's Feb-2026 endpoints (`POST /me/playlists`, `/playlists/{id}/items`).

### Cache (`src/lib/cache.ts`)
- **Deployed:** Upstash Redis. There's one hash per cache name, at key `unshuffle:<name>`. It reads `UPSTASH_REDIS_REST_*`, or `KV_REST_API_*` (the names Vercel's integration uses).
- **Local without Redis settings:** JSON files in `.cache/` (gitignored).
- **Cache names:** `song-vibes-v2` (labels per track ID), `lastfm-track-tags`, `lastfm-artist-tags`.
  Changing the vibe catalogue means bumping the cache name (for example `-v3`), so songs get relabelled.
- **Seeding Redis:** `npm run upload-cache` copies `.cache/` into Redis, using the settings in `.env.local`.

### Landing page (`src/app/page.tsx`, `src/app/floating-covers.tsx`)
- 60 album covers from the owner's Liked Songs are stored in `public/covers/01.jpg`–`60.jpg`, one per album, across 13 languages.
  They were fetched once through Spotify's public oEmbed endpoint; there's no runtime API call.
- Each request picks 16 covers at random. Each one gets a jittered position, size and tilt, plus three random waypoints to wander between
  (CSS variables feeding the `cover-wander` keyframes in `globals.css`).
- Calling `connection()` makes the covers render per request. They stream in through `<Suspense>`, behind the static hero.
- On mobile only 5 covers show (spots without `wide`). Motion stops for `prefers-reduced-motion`.

## Tech

- Next.js **16.4** App Router with `cacheComponents` and `partialPrefetching` on, React 19.3, Tailwind 4, TypeScript.
  **Check the bundled docs in `node_modules/next/dist/docs/` before writing Next code**; for example, `next/image` uses `preload`/`loading`, not `priority`.
- Libraries: `groq-sdk`, `@google/genai`, `@anthropic-ai/sdk`, `@upstash/redis`.
- Dev server: `npm run dev` (bound to `127.0.0.1:3000`; Spotify rejects `localhost` redirect URIs).

## Deployment (Vercel)

- Team `its-ayush543s-projects`, project `unshuffle` (linked in `.vercel/`). Production domain: `unshuffle-devx.vercel.app`.
  `unshuffle-gules.vercel.app` is still attached as an old alias. **`unshuffle.vercel.app` belongs to someone else.**
- Upstash store `upstash-kv-coffee-arrow` is connected to all environments.
- Production env vars: `APP_URL` (= `https://unshuffle-devx.vercel.app`), `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
  `GROQ_API_KEY`, `GEMINI_API_KEY`, `LASTFM_API_KEY`, `KV_REST_API_*` (set by the integration).
- Spotify dashboard redirect URIs: `https://unshuffle-devx.vercel.app/api/auth/callback` and `http://127.0.0.1:3000/api/auth/callback`.
- If `APP_URL` changes, update the Spotify redirect URI too, then redeploy.

### Known limits
- Spotify app is in **development mode**: only accounts added under *User Management* in the Spotify dashboard can sign in.
- Hobby plan functions max out at 300s; a very large first-time library could hit that.
- One shared Groq key for all users (free-tier rate limits).

## How to work on this project (owner's preferences)

- **No screenshots.** Don't take screenshots or save preview images on the PC. Verify with eslint, `tsc --noEmit` and `npm run build`;
  the owner checks visuals locally with `npm run dev`.
- **Commit and push only when asked.** Pushing to `main` deploys to production. After pushing, check that the Vercel deployment
  succeeded: `gh api repos/its-ayush543/Unshuffle/commits/<sha>/status`.
- Use the **Vercel CLI** (it's logged in). The Vercel MCP connector doesn't have access to this team.
- **Auto mode blocks `vercel redeploy`.** Give the owner the command to run with `!`, for example
  `! vercel redeploy https://unshuffle-devx.vercel.app --environment production`.
- When piping values into `vercel env` from PowerShell, a BOM gets prepended. Use bash `printf` instead.
- Never print or commit secrets. `.env*` files are gitignored, except `.env.example`.

## Ideas / next up

Recruiter demo plan (agreed 2026-11-29). Recruiters can't sign in because of Spotify's development-mode allowlist.
1. **No-login `/demo`** (built): `src/app/demo/page.tsx` renders `<Unshuffler demo />`, and `/api/demo` streams the same
   events as `/api/analyze` from `src/data/demo-library.json`. That snapshot holds 300 of the owner's labelled Liked Songs,
   chosen so every vibe keeps at least 10 songs; it makes 20 playlists. Saving is off in the demo. The landing page links to it.
   Rebuild the snapshot with `npm run demo-snapshot`. It reads public open.spotify.com track pages, not the Web API: on
   2026-11-29, parallel Web API lookups got the app's credentials rate-limited for about 24h.
2. Create 3–4 public playlists from the demo results and link them from the demo's save notice.
3. A "How it works" section (pipeline diagram + engineering highlights) and a GitHub link.
4. A 30–60s screen-recorded walkthrough (the owner records it).
5. A friendly message when a Spotify account that isn't on the allowlist tries to sign in.

**Spotify rate limits:** never fire Spotify Web API calls in parallel from scripts. A 429 can come with a Retry-After of about 24h.
