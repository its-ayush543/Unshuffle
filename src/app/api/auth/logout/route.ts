import { NextResponse } from "next/server";
import { spotifyConfig } from "@/lib/spotify";
import { clearTokens } from "@/lib/session";

export async function POST() {
  await clearTokens();
  return NextResponse.redirect(`${spotifyConfig().appUrl}/`, 303);
}
