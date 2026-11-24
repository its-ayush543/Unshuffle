// Last.fm community tags ("chill", "sad", "summer", "workout"…) give Claude
// real listener signal about how a song feels, beyond its title and artist.
import { JsonCache } from "./cache";

const trackTagCache = new JsonCache<string[]>("lastfm-track-tags");
const artistTagCache = new JsonCache<string[]>("lastfm-artist-tags");

// Tags that say nothing about vibe.
const NOISE = new Set(["seen live", "favorites", "favourite", "favorite", "my favorites", "awesome", "love", "spotify", "beautiful", "amazing", "best", "cool", "good"]);

export function lastfmEnabled() {
  return Boolean(process.env.LASTFM_API_KEY);
}

async function call(params: Record<string, string>): Promise<{ toptags?: { tag?: { name: string; count: number }[] } } | null> {
  const url = new URL("https://ws.audioscrobbler.com/2.0/");
  url.search = new URLSearchParams({ ...params, api_key: process.env.LASTFM_API_KEY!, format: "json", autocorrect: "1" }).toString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { cache: "no-store" });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return null;
    const json = await res.json();
    return json.error ? null : json; // e.g. error 6 = track not found
  }
  return null;
}

function cleanTags(raw: { name: string; count: number }[] | undefined, max = 8) {
  return (raw ?? [])
    .filter((t) => t.count >= 5)
    .map((t) => t.name.toLowerCase().trim())
    .filter((t) => t.length > 1 && t.length < 30 && !NOISE.has(t))
    .slice(0, max);
}

async function artistTags(artist: string): Promise<string[]> {
  const key = artist.toLowerCase();
  const cached = await artistTagCache.get(key);
  if (cached) return cached;
  const json = await call({ method: "artist.getTopTags", artist });
  const tags = cleanTags(json?.toptags?.tag, 5);
  await artistTagCache.setMany({ [key]: tags });
  return tags;
}

/** Top tags for a track, falling back to the artist's tags when the track has few. */
export async function getTags(trackId: string, title: string, artist: string): Promise<string[]> {
  if (!lastfmEnabled()) return [];
  const cached = await trackTagCache.get(trackId);
  if (cached) return cached;

  const json = await call({ method: "track.getTopTags", track: title, artist });
  let tags = cleanTags(json?.toptags?.tag);
  if (tags.length < 3) {
    const extra = await artistTags(artist);
    tags = [...new Set([...tags, ...extra])].slice(0, 8);
  }
  await trackTagCache.setMany({ [trackId]: tags });
  return tags;
}
