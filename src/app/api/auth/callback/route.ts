import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { COOKIE, exchangeCode, spotifyConfig } from "@/lib/spotify";
import { saveTokens } from "@/lib/session";

export async function GET(request: NextRequest) {
  await connection();
  const { appUrl } = spotifyConfig();
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error");

  const store = await cookies();
  const expectedState = store.get(COOKIE.state)?.value;
  store.delete(COOKIE.state);

  if (error) {
    return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(error)}`, 302);
  }
  if (!code || !state || state !== expectedState) {
    return NextResponse.redirect(`${appUrl}/?error=state_mismatch`, 302);
  }

  try {
    await saveTokens(await exchangeCode(code));
  } catch (e) {
    console.error(e);
    return NextResponse.redirect(`${appUrl}/?error=token_exchange_failed`, 302);
  }

  return NextResponse.redirect(`${appUrl}/library`, 302);
}
