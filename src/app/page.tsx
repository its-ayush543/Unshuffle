import Link from "next/link";
import { Suspense } from "react";
import { FloatingCovers } from "./floating-covers";

const ERRORS: Record<string, string> = {
  access_denied: "You cancelled the Spotify login. No worries, try again whenever you're ready.",
  state_mismatch: "Login check failed. Please try again.",
  token_exchange_failed: "Couldn't finish signing in with Spotify. Check your app credentials in .env.local.",
  session_expired: "Your session expired. Please sign in again.",
};

async function ErrorMessage({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const { error } = await searchParams;
  if (typeof error !== "string") return null;
  return (
    <p role="alert" className="mt-8 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
      {ERRORS[error] ?? `Something went wrong (${error}).`}
    </p>
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="relative isolate flex flex-1 flex-col items-center justify-center overflow-hidden px-6 py-24 text-center">
      <Suspense fallback={null}>
        <FloatingCovers />
      </Suspense>
      <div className="relative flex w-full flex-col items-center">
      <p className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-accent">Unshuffle</p>
      <h1 className="max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
        Your liked songs, unshuffled into a playlist for every mood.
      </h1>
      <p className="mt-6 max-w-xl text-lg text-muted">
        Connect Spotify and we&apos;ll sort your Liked Songs into vibe playlists like &ldquo;3am overthinking
        club&rdquo;, &ldquo;gym arc unlocked&rdquo; or &ldquo;monsoon + window seat&rdquo;. Keep the ones you love; skip the rest.
      </p>

      <Suspense fallback={null}>
        <ErrorMessage searchParams={searchParams} />
      </Suspense>

      <a
        href="/api/auth/login"
        className="mt-10 inline-flex h-12 items-center rounded-full bg-accent px-8 font-semibold text-black transition hover:brightness-110"
      >
        Connect with Spotify
      </a>
      <Link href="/demo" className="mt-4 text-sm font-medium text-muted underline-offset-4 hover:text-foreground hover:underline">
        or try the demo, no login needed →
      </Link>
      <p className="mt-4 text-xs text-muted">
        We only read your Liked Songs. Nothing is posted or changed until you choose to save a playlist.
      </p>
      </div>
    </main>
  );
}
