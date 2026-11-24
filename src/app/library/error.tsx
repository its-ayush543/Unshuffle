"use client"; // Error boundaries must be Client Components

import Link from "next/link";
import { useEffect } from "react";

export default function LibraryError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold">Spotify didn&apos;t answer this time</h1>
      <p className="mt-3 text-muted">
        We couldn&apos;t load your Liked Songs. This is usually a temporary hiccup on Spotify&apos;s side. Give it a
        few seconds and try again.
      </p>
      <div className="mt-8 flex gap-3">
        <button
          onClick={() => retry()}
          className="h-11 rounded-full bg-accent px-6 font-semibold text-black transition hover:brightness-110"
        >
          Try again
        </button>
        <Link href="/" className="flex h-11 items-center rounded-full border border-line px-6 hover:bg-surface">
          Back home
        </Link>
      </div>
    </main>
  );
}
