import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { COOKIE, SPOTIFY_SCOPES, spotifyConfig } from "@/lib/spotify";

export async function GET() {
  await connection(); // always run per request: each login needs a fresh state value
  const { clientId, redirectUri } = spotifyConfig();
  const state = randomBytes(16).toString("hex");

  (await cookies()).set(COOKIE.state, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: redirectUri,
    state,
  });

  return NextResponse.redirect(`https://accounts.spotify.com/authorize?${params}`, 302);
}
