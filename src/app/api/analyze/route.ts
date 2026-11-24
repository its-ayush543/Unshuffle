import { connection } from "next/server";
import { mapLimit } from "@/lib/cache";
import { getTags, lastfmEnabled } from "@/lib/lastfm";
import { suggestPlaylists } from "@/lib/playlists";
import { getAccessTokenForRoute } from "@/lib/session";
import { getAllLikedSongs, SpotifyAuthError } from "@/lib/spotify";
import { getCachedVibe, labelAll, type SongInput, type SongVibe } from "@/lib/vibes";

// Labelling 500 songs can take a few minutes on a free tier.
export const maxDuration = 300;

export type AnalyzeEvent =
  | { type: "progress"; stage: "songs" | "tags" | "vibes"; done: number; total: number }
  | { type: "done"; tracks: Awaited<ReturnType<typeof getAllLikedSongs>>; playlists: ReturnType<typeof suggestPlaylists>; unlabelled: number; warning: string | null }
  | { type: "error"; message: string };

/**
 * Streams newline-delimited JSON progress events, then the suggested playlists.
 * Runs server-side so the Claude and Last.fm keys never reach the browser.
 */
export async function POST() {
  await connection();
  const accessToken = await getAccessTokenForRoute();
  if (!accessToken) return Response.json({ error: "Not signed in" }, { status: 401 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AnalyzeEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        send({ type: "progress", stage: "songs", done: 0, total: 1 });
        const tracks = await getAllLikedSongs(accessToken);
        send({ type: "progress", stage: "songs", done: 1, total: 1 });

        // Songs we've already labelled (by any previous run) are free.
        const labels: Record<string, SongVibe> = {};
        const todo: typeof tracks = [];
        for (const t of tracks) {
          const cached = await getCachedVibe(t.id);
          if (cached) labels[t.id] = cached;
          else todo.push(t);
        }

        // 1. Last.fm tags for the new songs.
        let tagged = 0;
        const inputs: SongInput[] = await mapLimit(todo, lastfmEnabled() ? 5 : 50, async (t) => {
          const tags = await getTags(t.id, t.name, t.artists[0] ?? "").catch(() => []);
          tagged++;
          if (tagged % 10 === 0 || tagged === todo.length) send({ type: "progress", stage: "tags", done: tagged, total: todo.length });
          return { id: t.id, title: t.name, artists: t.artists, album: t.album, tags };
        });

        // 2. AI vibe labels. labelAll() handles batching, pacing and retries per provider.
        let batchError: string | null = null;
        if (inputs.length > 0) {
          send({ type: "progress", stage: "vibes", done: 0, total: inputs.length });
          const result = await labelAll(inputs, (done, total) => send({ type: "progress", stage: "vibes", done, total }));
          Object.assign(labels, result.labels);
          batchError = result.error;
        }

        // Every batch failed: show the reason instead of an empty result.
        if (batchError && Object.keys(labels).length === 0) {
          send({ type: "error", message: `Couldn't label your songs: ${batchError}` });
          return;
        }

        const playlists = suggestPlaylists(tracks.map((t) => t.id), labels);
        const unlabelled = tracks.filter((t) => !labels[t.id]).length;
        send({ type: "done", tracks, playlists, unlabelled, warning: unlabelled > 0 ? batchError : null });
      } catch (e) {
        console.error(e);
        const message =
          e instanceof SpotifyAuthError
            ? "Your Spotify session expired. Refresh the page to sign in again."
            : e instanceof Error && e.message.startsWith("No AI key found")
              ? e.message
              : "Something went wrong while analysing your library. Check the terminal for details and try again.";
        send({ type: "error", message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
