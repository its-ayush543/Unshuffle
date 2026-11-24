import { cookies } from "next/headers";
import { connection } from "next/server";
import { COOKIE, refreshAccessToken, type TokenResponse } from "./spotify";

const isProd = process.env.NODE_ENV === "production";

const base = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax" as const,
  path: "/",
};

/** Store tokens in httpOnly cookies. Only call from a Route Handler or Server Function. */
export async function saveTokens(tokens: TokenResponse) {
  const store = await cookies();
  // Refresh a minute early to avoid using a token right as it expires.
  const expiresAt = Date.now() + (tokens.expires_in - 60) * 1000;
  store.set(COOKIE.access, tokens.access_token, { ...base, maxAge: tokens.expires_in });
  store.set(COOKIE.expires, String(expiresAt), { ...base, maxAge: 60 * 60 * 24 * 30 });
  if (tokens.refresh_token) {
    store.set(COOKIE.refresh, tokens.refresh_token, { ...base, maxAge: 60 * 60 * 24 * 30 });
  }
}

export async function clearTokens() {
  const store = await cookies();
  store.delete(COOKIE.access);
  store.delete(COOKIE.refresh);
  store.delete(COOKIE.expires);
}

export type SessionState =
  | { status: "signed-out" }
  | { status: "needs-refresh" }
  | { status: "ok"; accessToken: string };

/**
 * For Route Handlers: returns a usable access token, refreshing it (and
 * updating cookies) if it has expired. Returns null when signed out.
 */
export async function getAccessTokenForRoute(): Promise<string | null> {
  const session = await getSession();
  if (session.status === "ok") return session.accessToken;
  if (session.status === "signed-out") return null;
  const refresh = (await cookies()).get(COOKIE.refresh)?.value;
  if (!refresh) return null;
  try {
    const tokens = await refreshAccessToken(refresh);
    await saveTokens(tokens);
    return tokens.access_token;
  } catch {
    return null;
  }
}

/** Read-only check, safe in Server Components. */
export async function getSession(): Promise<SessionState> {
  // Session checks depend on the current time and the user's cookies,
  // so they must run per request, never at build/prerender time.
  await connection();
  const store = await cookies();
  const access = store.get(COOKIE.access)?.value;
  const refresh = store.get(COOKIE.refresh)?.value;
  const expires = Number(store.get(COOKIE.expires)?.value ?? 0);

  if (access && Date.now() < expires) return { status: "ok", accessToken: access };
  if (refresh) return { status: "needs-refresh" };
  return { status: "signed-out" };
}
