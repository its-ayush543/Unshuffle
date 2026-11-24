// Turns per-song vibe labels into suggested playlists. Pure functions, no I/O.
import { VIBES, VIBE_IDS, type SongVibe, type VibeId } from "./vibes";

export const MIN_PLAYLIST_SIZE = 8;

export type SuggestedPlaylist = {
  vibe: VibeId;
  emoji: string;
  name: string;
  description: string;
  trackIds: string[];
};

export function suggestPlaylists(trackIds: string[], labels: Record<string, SongVibe>): SuggestedPlaylist[] {
  const byVibe = new Map<VibeId, { id: string; rank: number; energy: number }[]>();

  for (const id of trackIds) {
    const label = labels[id];
    if (!label) continue;
    label.vibes.forEach((vibe, rank) => {
      if (!byVibe.has(vibe)) byVibe.set(vibe, []);
      byVibe.get(vibe)!.push({ id, rank, energy: label.energy });
    });
  }

  return VIBE_IDS.flatMap((vibe) => {
    const songs = byVibe.get(vibe) ?? [];
    if (songs.length < MIN_PLAYLIST_SIZE) return [];
    // Best fits first, then calm → intense so the playlist builds naturally.
    songs.sort((a, b) => a.rank - b.rank || a.energy - b.energy);
    const { emoji, name, blurb } = VIBES[vibe];
    return [{ vibe, emoji, name, description: blurb, trackIds: songs.map((s) => s.id) }];
  }).sort((a, b) => b.trackIds.length - a.trackIds.length);
}
