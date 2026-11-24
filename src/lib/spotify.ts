// Server-only helpers for talking to Spotify's Accounts service and Web API.

export const SPOTIFY_SCOPES = [
  "user-library-read", // read Liked Songs
  "playlist-modify-private", // create the playlists the user keeps
  "playlist-modify-public",
  "user-read-private",
].join(" ");

export const COOKIE = {
  access: "us_access",
  refresh: "us_refresh",
  expires: "us_expires",
  state: "us_oauth_state",
} as const;

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env.local and fill it in.`);
  }
  return value;
}

export function spotifyConfig() {
  const appUrl = env("APP_URL").replace(/\/$/, "");
  return {
    clientId: env("SPOTIFY_CLIENT_ID"),
    clientSecret: env("SPOTIFY_CLIENT_SECRET"),
    appUrl,
    redirectUri: `${appUrl}/api/auth/callback`,
  };
}

export type TokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  scope: string;
};

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const { clientId, clientSecret } = spotifyConfig();
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64"),
    },
    body: new URLSearchParams(body),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Spotify token request failed (${res.status}): ${await res.text()}`);
  }
  return res.json();
}

export function exchangeCode(code: string) {
  return tokenRequest({
    grant_type: "authorization_code",
    code,
    redirect_uri: spotifyConfig().redirectUri,
  });
}

export function refreshAccessToken(refreshToken: string) {
  return tokenRequest({ grant_type: "refresh_token", refresh_token: refreshToken });
}

// ---------- Web API ----------

export type Track = {
  id: string;
  name: string;
  artists: string[];
  album: string;
  imageUrl: string | null;
  durationMs: number;
  addedAt: string;
};

export type SpotifyUser = {
  id: string;
  display_name: string | null;
  images?: { url: string }[];
};

export class SpotifyAuthError extends Error {}

const MAX_ATTEMPTS = 4;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api<T>(accessToken: string, url: string, init?: { method: "POST"; body: unknown }): Promise<T> {
  const fullUrl = url.startsWith("http") ? url : `https://api.spotify.com/v1${url}`;

  for (let attempt = 1; ; attempt++) {
    const res = await fetch(fullUrl, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init ? { "Content-Type": "application/json" } : {}),
      },
      body: init ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
    if (res.ok) return res.json();
    if (res.status === 401) throw new SpotifyAuthError("Spotify session expired");

    // 429 = rate limited, 5xx = Spotify having a moment (e.g. 503 "Turnstile Unavailable").
    // Both are usually temporary, so wait and try again.
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < MAX_ATTEMPTS) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const waitMs = retryAfter > 0 ? Math.min(retryAfter, 10) * 1000 : 500 * 2 ** (attempt - 1);
      console.warn(`Spotify ${res.status} on ${url}; retrying in ${waitMs}ms (attempt ${attempt}/${MAX_ATTEMPTS})`);
      await sleep(waitMs);
      continue;
    }
    throw new Error(`Spotify API ${url} failed (${res.status}): ${await res.text()}`);
  }
}

/**
 * Create a private playlist and fill it. Uses the endpoints Spotify introduced in
 * February 2026 (POST /me/playlists and /playlists/{id}/items).
 */
export async function createPlaylist(accessToken: string, name: string, description: string, trackIds: string[]) {
  const playlist = await api<{ id: string; external_urls: { spotify: string } }>(accessToken, "/me/playlists", {
    method: "POST",
    body: { name, description, public: false },
  });
  // Spotify accepts at most 100 items per request.
  for (let i = 0; i < trackIds.length; i += 100) {
    await api(accessToken, `/playlists/${playlist.id}/items`, {
      method: "POST",
      body: { uris: trackIds.slice(i, i + 100).map((id) => `spotify:track:${id}`) },
    });
  }
  return { id: playlist.id, url: playlist.external_urls.spotify };
}

export function getMe(accessToken: string) {
  return api<SpotifyUser>(accessToken, "/me");
}

type SavedTracksPage = {
  next: string | null;
  total: number;
  items: {
    added_at: string;
    track: {
      id: string | null;
      name: string;
      duration_ms: number;
      artists: { name: string }[];
      album: { name: string; images: { url: string; width: number | null }[] };
    } | null;
  }[];
};

/** Fetch every song in the user's Liked Songs (50 per request). */
export async function getAllLikedSongs(accessToken: string): Promise<Track[]> {
  const tracks: Track[] = [];
  let url: string | null = "/me/tracks?limit=50";
  while (url) {
    const page: SavedTracksPage = await api<SavedTracksPage>(accessToken, url);
    for (const item of page.items) {
      const t = item.track;
      if (!t || !t.id) continue; // local files / unavailable tracks
      const images = t.album.images ?? [];
      // Smallest image is plenty for a list row.
      const image = images.length ? images[images.length - 1] : null;
      tracks.push({
        id: t.id,
        name: t.name,
        artists: t.artists.map((a) => a.name),
        album: t.album.name,
        imageUrl: image?.url ?? null,
        durationMs: t.duration_ms,
        addedAt: item.added_at,
      });
    }
    url = page.next;
  }
  return tracks;
}
