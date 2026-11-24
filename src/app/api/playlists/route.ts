import { connection } from "next/server";
import { getAccessTokenForRoute } from "@/lib/session";
import { createPlaylist } from "@/lib/spotify";

type Body = { name?: unknown; description?: unknown; trackIds?: unknown };

/** Save one playlist the user chose to keep to their Spotify library. */
export async function POST(request: Request) {
  await connection();
  const accessToken = await getAccessTokenForRoute();
  if (!accessToken) return Response.json({ error: "Not signed in" }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as Body;
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const description = typeof body.description === "string" ? body.description.slice(0, 300) : "";
  const trackIds = Array.isArray(body.trackIds)
    ? body.trackIds.filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9]{22}$/.test(id))
    : [];

  if (!name || trackIds.length === 0) {
    return Response.json({ error: "A playlist needs a name and at least one song." }, { status: 400 });
  }

  try {
    const playlist = await createPlaylist(accessToken, name, `${description} Made with Unshuffle.`.trim(), trackIds);
    return Response.json(playlist);
  } catch (e) {
    console.error(e);
    const forbidden = e instanceof Error && e.message.includes("(403)");
    return Response.json(
      {
        error: forbidden
          ? "Spotify refused to create the playlist (403). Make sure your account is listed under User Management in your Spotify app."
          : "Couldn't save this playlist to Spotify. Please try again.",
      },
      { status: 502 },
    );
  }
}
