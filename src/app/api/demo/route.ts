import { connection } from "next/server";
import type { AnalyzeEvent } from "@/app/api/analyze/route";
import snapshot from "@/data/demo-library.json";
import { suggestPlaylists } from "@/lib/playlists";
import type { Track } from "@/lib/spotify";
import type { SongVibe } from "@/lib/vibes";

// The no-login demo: the owner's Liked Songs, frozen in src/data/demo-library.json
// (rebuild with `npm run demo-snapshot`). Streams the same events as /api/analyze, with
// short pauses so visitors see each stage, but calls no outside service.
const tracks = snapshot.tracks as Track[];
const labels = snapshot.labels as Record<string, SongVibe>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST() {
  await connection();
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: AnalyzeEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      const total = tracks.length;

      send({ type: "progress", stage: "songs", done: 0, total: 1 });
      await sleep(700);
      send({ type: "progress", stage: "songs", done: 1, total: 1 });
      for (const stage of ["tags", "vibes"] as const) {
        for (let step = 0; step <= 10; step++) {
          send({ type: "progress", stage, done: Math.round((total * step) / 10), total });
          await sleep(110);
        }
      }

      const playlists = suggestPlaylists(tracks.map((t) => t.id), labels);
      send({ type: "done", tracks, playlists, unlabelled: 0, warning: null });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
