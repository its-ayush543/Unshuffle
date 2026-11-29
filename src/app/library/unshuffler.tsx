"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import type { AnalyzeEvent } from "@/app/api/analyze/route";
import type { SuggestedPlaylist } from "@/lib/playlists";
import type { Track } from "@/lib/spotify";
import { SortingCovers } from "./sorting-covers";

type Draft = SuggestedPlaylist & {
  title: string; // editable name
  selected: boolean;
  open: boolean;
  save: { state: "idle" | "saving" | "saved" | "error"; url?: string; error?: string };
};

type Progress = { stage: "songs" | "tags" | "vibes"; done: number; total: number };

const STAGE_LABEL: Record<Progress["stage"], string> = {
  songs: "Fetching your Liked Songs",
  tags: "Reading listener tags from Last.fm",
  vibes: "Working out the vibe of each song",
};

/**
 * `demo`: run on the frozen demo library (/api/demo) instead of the signed-in user's songs.
 * Everything works the same except saving, which needs a Spotify login.
 */
export function Unshuffler({ demo = false }: { demo?: boolean }) {
  const [phase, setPhase] = useState<"idle" | "running" | "done" | "error">("idle");
  const [demoSaveNotice, setDemoSaveNotice] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tracks, setTracks] = useState<Map<string, Track>>(new Map());
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [summary, setSummary] = useState<{ total: number; unlabelled: number; warning: string | null } | null>(null);

  async function analyze() {
    setPhase("running");
    setError(null);
    setProgress(null);
    try {
      const res = await fetch(demo ? "/api/demo" : "/api/analyze", { method: "POST" });
      if (res.status === 401 && !demo) {
        // A full navigation is intended: the refresh route handler sets cookies and redirects back.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/api/auth/refresh?next=/library";
        return;
      }
      if (!res.ok || !res.body) throw new Error("The server couldn't start the analysis.");

      // Read newline-delimited JSON events as they stream in.
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as AnalyzeEvent;
          if (event.type === "progress") setProgress(event);
          else if (event.type === "error") throw new Error(event.message);
          else if (event.type === "done") {
            setTracks(new Map(event.tracks.map((t) => [t.id, t])));
            setDrafts(
              event.playlists.map((p) => ({ ...p, title: p.name, selected: false, open: false, save: { state: "idle" } })),
            );
            setSummary({ total: event.tracks.length, unlabelled: event.unlabelled, warning: event.warning });
            setPhase("done");
            return;
          }
        }
      }
      throw new Error("The analysis stopped unexpectedly. Please try again.");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }

  function update(vibe: string, change: (d: Draft) => Partial<Draft>) {
    setDrafts((ds) => ds.map((d) => (d.vibe === vibe ? { ...d, ...change(d) } : d)));
  }

  async function saveSelected() {
    if (demo) {
      setDemoSaveNotice(true);
      return;
    }
    for (const d of drafts.filter((d) => d.selected && d.save.state !== "saved")) {
      update(d.vibe, () => ({ save: { state: "saving" } }));
      try {
        const res = await fetch("/api/playlists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: d.title, description: d.description, trackIds: d.trackIds }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Save failed");
        update(d.vibe, () => ({ save: { state: "saved", url: json.url } }));
      } catch (e) {
        update(d.vibe, () => ({ save: { state: "error", error: e instanceof Error ? e.message : String(e) } }));
      }
    }
  }

  const selectedCount = drafts.filter((d) => d.selected && d.save.state !== "saved").length;
  const saving = drafts.some((d) => d.save.state === "saving");

  if (phase === "idle" || phase === "error") {
    return (
      <section className="rounded-2xl border border-line bg-surface p-8 text-center">
        <h2 className="text-xl font-semibold">Ready to unshuffle?</h2>
        <p className="mx-auto mt-2 max-w-md text-muted">
          {demo ? (
            <>
              See what Unshuffle does with a real library of Liked Songs: every song gets a vibe, and the songs are
              grouped into playlists you can browse and edit.
            </>
          ) : (
            <>
              We&apos;ll read your Liked Songs, figure out the vibe of each one, and suggest playlists. The first run takes
              a minute or two; after that it&apos;s much faster.
            </>
          )}
        </p>
        {error && (
          <p role="alert" className="mx-auto mt-6 max-w-md rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <button
          onClick={analyze}
          className="mt-6 h-12 rounded-full bg-accent px-8 font-semibold text-black transition hover:brightness-110"
        >
          {phase === "error" ? "Try again" : demo ? "Unshuffle the demo library" : "Unshuffle my library"}
        </button>
      </section>
    );
  }

  if (phase === "running") {
    const pct = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <section className="rounded-2xl border border-line bg-surface p-8" aria-live="polite">
        <SortingCovers />
        <p className="font-medium">{progress ? STAGE_LABEL[progress.stage] : "Starting…"}</p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-sm tabular-nums text-muted">
          {progress && progress.stage !== "songs" ? `${progress.done} / ${progress.total} songs` : " "}
        </p>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">{drafts.length} playlists suggested</h2>
          <p className="text-sm text-muted">
            Tick the ones you want, tweak names or remove songs, then save them to Spotify.
          </p>
          {demoSaveNotice && (
            <p role="status" className="mt-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm">
              Saving is turned off in the demo, because it needs a Spotify account.{" "}
              <a href="/api/auth/login" className="font-medium text-accent underline">
                Connect Spotify
              </a>{" "}
              to unshuffle and save your own Liked Songs.
            </p>
          )}
          {summary && summary.unlabelled > 0 && (
            <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
              {summary.unlabelled} of {summary.total} songs aren&apos;t labelled yet. {summary.warning ?? "Re-run to try them again."}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={analyze} className="h-11 rounded-full border border-line px-5 text-sm hover:bg-surface">
            Re-run
          </button>
          <button
            onClick={saveSelected}
            disabled={selectedCount === 0 || saving}
            className="h-11 rounded-full bg-accent px-6 font-semibold text-black transition hover:brightness-110 disabled:opacity-40"
          >
            {saving ? "Saving…" : `Save ${selectedCount || ""} to Spotify`}
          </button>
        </div>
      </div>

      {drafts.length === 0 && (
        <p className="rounded-xl border border-line bg-surface p-6 text-muted">
          Not enough songs shared a vibe to make playlists yet. Like a few more songs and try again.
        </p>
      )}

      <ul className="grid gap-4">
        {drafts.map((d) => (
          <PlaylistCard key={d.vibe} draft={d} tracks={tracks} onChange={(c) => update(d.vibe, c)} />
        ))}
      </ul>
    </section>
  );
}

function PlaylistCard({
  draft: d,
  tracks,
  onChange,
}: {
  draft: Draft;
  tracks: Map<string, Track>;
  onChange: (change: (d: Draft) => Partial<Draft>) => void;
}) {
  const covers = useMemo(
    () => d.trackIds.slice(0, 4).map((id) => tracks.get(id)?.imageUrl ?? null),
    [d.trackIds, tracks],
  );
  const saved = d.save.state === "saved";

  return (
    <li className={`rounded-2xl border bg-surface p-4 transition ${d.selected ? "border-accent" : "border-line"}`}>
      <div className="flex items-center gap-4">
        <input
          type="checkbox"
          aria-label={`Keep ${d.title}`}
          checked={d.selected || saved}
          disabled={saved}
          onChange={(e) => onChange(() => ({ selected: e.target.checked }))}
          className="size-5 shrink-0 accent-[var(--accent)]"
        />
        <div className="grid size-14 shrink-0 grid-cols-2 overflow-hidden rounded-lg bg-line">
          {covers.map((src, i) =>
            src ? <Image key={i} src={src} alt="" width={28} height={28} className="size-7 object-cover" /> : <div key={i} />,
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span aria-hidden>{d.emoji}</span>
            <input
              value={d.title}
              disabled={saved}
              onChange={(e) => onChange(() => ({ title: e.target.value }))}
              aria-label="Playlist name"
              className="min-w-0 flex-1 truncate rounded bg-transparent font-semibold outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
          <p className="truncate text-sm text-muted">
            {d.trackIds.length} songs · {d.description}
          </p>
        </div>
        <button
          onClick={() => onChange((x) => ({ open: !x.open }))}
          aria-expanded={d.open}
          className="shrink-0 rounded-full border border-line px-3 py-1.5 text-sm hover:bg-background"
        >
          {d.open ? "Hide" : "Songs"}
        </button>
      </div>

      {d.save.state === "saved" && (
        <p className="mt-3 text-sm text-accent">
          ✓ Saved to Spotify.{" "}
          <a href={d.save.url} target="_blank" rel="noreferrer" className="underline">
            Open playlist
          </a>
        </p>
      )}
      {d.save.state === "error" && <p className="mt-3 text-sm text-red-600 dark:text-red-400">{d.save.error}</p>}

      {d.open && (
        <ol className="mt-4 max-h-96 divide-y divide-line overflow-y-auto border-t border-line">
          {d.trackIds.map((id) => {
            const t = tracks.get(id);
            if (!t) return null;
            return (
              <li key={id} className="flex items-center gap-3 py-2">
                {t.imageUrl ? (
                  <Image src={t.imageUrl} alt="" width={36} height={36} className="size-9 shrink-0 rounded" />
                ) : (
                  <div className="size-9 shrink-0 rounded bg-line" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.name}</p>
                  <p className="truncate text-xs text-muted">{t.artists.join(", ")}</p>
                </div>
                {!saved && (
                  <button
                    onClick={() => onChange((x) => ({ trackIds: x.trackIds.filter((tid) => tid !== id) }))}
                    aria-label={`Remove ${t.name}`}
                    className="shrink-0 rounded-full px-2 py-1 text-muted hover:bg-background hover:text-foreground"
                  >
                    ✕
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </li>
  );
}
