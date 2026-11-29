import type { Metadata } from "next";
import Link from "next/link";
import { Unshuffler } from "../library/unshuffler";

export const metadata: Metadata = {
  title: "Unshuffle demo",
  description: "Try Unshuffle without logging in: a real library of Liked Songs, sorted into vibe playlists.",
};

export default function DemoPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-muted hover:text-foreground">
            ← Unshuffle
          </Link>
          <h1 className="text-3xl font-semibold tracking-tight">Try the demo</h1>
        </div>
        <a
          href="/api/auth/login"
          className="rounded-full border border-line px-4 py-2 text-sm hover:bg-surface"
        >
          Use my own Spotify
        </a>
      </header>
      <p className="mb-8 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
        You&apos;re looking at <span className="font-medium text-foreground">Ayush&apos;s Liked Songs</span>, labelled by
        the same pipeline real users get (Last.fm listener tags + AI). No login needed, and nothing here touches
        anyone&apos;s Spotify account.
      </p>
      <Unshuffler demo />
    </main>
  );
}
