import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { getMe, SpotifyAuthError } from "@/lib/spotify";
import { Unshuffler } from "./unshuffler";

export default function LibraryPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <Suspense fallback={<LoadingState />}>
        <Library />
      </Suspense>
    </main>
  );
}

async function Library() {
  const session = await getSession();
  if (session.status === "signed-out") redirect("/");
  if (session.status === "needs-refresh") redirect("/api/auth/refresh?next=/library");

  let me;
  try {
    me = await getMe(session.accessToken);
  } catch (e) {
    if (e instanceof SpotifyAuthError) redirect("/api/auth/refresh?next=/library");
    throw e;
  }

  return (
    <>
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Hi {me.display_name ?? "there"} 👋</p>
          <h1 className="text-3xl font-semibold tracking-tight">Unshuffle your Liked Songs</h1>
        </div>
        <form action="/api/auth/logout" method="post">
          <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-surface">Sign out</button>
        </form>
      </header>
      <Unshuffler />
    </>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-muted">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-accent" />
      <p>Connecting to Spotify…</p>
    </div>
  );
}
