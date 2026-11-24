import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { COOKIE, refreshAccessToken, spotifyConfig } from "@/lib/spotify";
import { clearTokens, saveTokens } from "@/lib/session";

// Server Components can't set cookies, so pages bounce here when the
// access token has expired, then come straight back.
export async function GET(request: NextRequest) {
  await connection();
  const { appUrl } = spotifyConfig();
  const next = request.nextUrl.searchParams.get("next") ?? "/library";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/library";

  const refresh = (await cookies()).get(COOKIE.refresh)?.value;
  if (!refresh) return NextResponse.redirect(`${appUrl}/`, 302);

  try {
    await saveTokens(await refreshAccessToken(refresh));
  } catch (e) {
    console.error(e);
    await clearTokens();
    return NextResponse.redirect(`${appUrl}/?error=session_expired`, 302);
  }
  return NextResponse.redirect(`${appUrl}${safeNext}`, 302);
}
