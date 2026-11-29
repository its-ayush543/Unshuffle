// Builds src/data/demo-library.json: the owner's labelled Liked Songs, frozen for the no-login /demo.
// Reads track IDs + vibe labels from .cache/song-vibes-v2.json and looks up each track's name,
// artists and album art from its public page on open.spotify.com (the page's <meta> tags).
//
//   npm run demo-snapshot
//
// Why not the Web API: the batch /tracks?ids= endpoint is blocked in development mode, and
// looking up 686 tracks one by one got the app's credentials rate-limited for ~24h once.
// The public pages need no credentials. Still one request at a time, with a pause, to be polite.
import { mkdir, readFile, writeFile } from "node:fs/promises";

/** How many songs the demo gets. Enough to fill most vibe playlists, small enough to load fast. */
const DEMO_SIZE = 300;
const MIN_PER_VIBE = 10; // a bit above the 8 a playlist needs, so removing a song or two doesn't drop it

const labels = JSON.parse(await readFile(".cache/song-vibes-v2.json", "utf8"));
const ids = pickDemoSongs(labels);

/**
 * Pick DEMO_SIZE songs that still cover every vibe: first make sure each vibe has MIN_PER_VIBE
 * songs (where the library has them), then fill the rest at random.
 */
function pickDemoSongs(all) {
  const shuffled = Object.keys(all).sort(() => Math.random() - 0.5);
  const picked = new Set();
  const count = {};
  for (const id of shuffled) {
    if (all[id].vibes.some((v) => (count[v] ?? 0) < MIN_PER_VIBE)) {
      picked.add(id);
      for (const v of all[id].vibes) count[v] = (count[v] ?? 0) + 1;
    }
  }
  for (const id of shuffled) {
    if (picked.size >= DEMO_SIZE) break;
    picked.add(id);
  }
  return [...picked];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

function meta(html, attr, name) {
  const m = html.match(new RegExp(`<meta ${attr}="${name}" content="([^"]*)"`));
  return m ? decode(m[1]) : null;
}

async function getTrack(trackId) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(`https://open.spotify.com/track/${trackId}`, {
      headers: { "User-Agent": "Mozilla/5.0 (unshuffle demo snapshot)" },
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      const wait = Number(res.headers.get("retry-after")) || 2 ** attempt;
      if (wait > 120) throw new Error(`open.spotify.com asked us to wait ${wait}s. Try again later.`);
      console.log(`${res.status} on ${trackId}, waiting ${wait}s`);
      await sleep(wait * 1000);
      continue;
    }
    const html = await res.text();
    const name = meta(html, "property", "og:title");
    const artists = meta(html, "name", "music:musician_description");
    if (!name || !artists) return null;
    // og:description is "Artists · Album · Song · Year".
    const parts = (meta(html, "property", "og:description") ?? "").split(" · ");
    // og:image is the 640px art; the same image ID with the 4851 prefix is the 64px version.
    const image = meta(html, "property", "og:image");
    return {
      id: trackId,
      name,
      artists: artists.split(", "),
      album: parts.length >= 4 ? parts[1] : name,
      imageUrl: image ? image.replace("ab67616d0000b273", "ab67616d00004851") : null,
      durationMs: Number(meta(html, "name", "music:duration") ?? 0) * 1000,
      addedAt: "",
    };
  }
  return null;
}

const tracks = [];
for (const [i, trackId] of ids.entries()) {
  const t = await getTrack(trackId);
  if (t) tracks.push(t);
  if ((i + 1) % 50 === 0) console.log(`${i + 1} / ${ids.length}`);
  await sleep(300);
}

const snapshot = {
  createdAt: new Date().toISOString(),
  tracks,
  labels: Object.fromEntries(tracks.map((t) => [t.id, labels[t.id]])),
};
await mkdir("src/data", { recursive: true });
await writeFile("src/data/demo-library.json", JSON.stringify(snapshot));
console.log(`Saved ${tracks.length} of ${ids.length} songs to src/data/demo-library.json`);
