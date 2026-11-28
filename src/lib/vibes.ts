// The vibe catalogue and the AI calls (Groq, Gemini or Claude) that label songs with it.
import Anthropic from "@anthropic-ai/sdk";
import { ApiError, GoogleGenAI } from "@google/genai";
import Groq from "groq-sdk";
import { JsonCache } from "./cache";

// Each vibe has a plain id + hint (what the AI reads, so it stays unambiguous) and a
// playlist name + blurb (what users see). Names follow how young listeners actually name
// playlists: lowercase, hyper-specific, a little self-aware, short enough that Spotify
// doesn't cut them off (~30 characters). All names are original.
export const VIBES = {
  "late-night-sad": { emoji: "🌙", name: "3am overthinking club", blurb: "lying awake, replaying every conversation", hint: "slow, sad or reflective songs for lying awake at night" },
  heartbreak: { emoji: "💔", name: "crying in the metro", blurb: "it's giving main character, but the sad one", hint: "breakup, heartbreak, painful longing" },
  situationship: { emoji: "🫠", name: "situationship soundtrack", blurb: "what are we? the songs don't know either", hint: "complicated, one-sided or unrequited love, pining" },
  romantic: { emoji: "💌", name: "delulu is the solulu", blurb: "for the crush who doesn't know you exist", hint: "dreamy, tender, in-love, crush songs" },
  wedding: { emoji: "💃", name: "baraat ready", blurb: "dhol, sangeet steps and that one uncle", hint: "wedding, sangeet, baraat, celebratory dhol songs" },
  dance: { emoji: "🪩", name: "dance like no one's filming", blurb: "bollywood bangers you know every step to", hint: "danceable bollywood or pop dance numbers" },
  party: { emoji: "🔊", name: "volume 100, neighbours 0", blurb: "pre-game, after-party, no skips", hint: "loud party bangers for a crowd" },
  workout: { emoji: "🏋️", name: "gym arc unlocked", blurb: "one more set. then another.", hint: "high-energy, aggressive, pumping workout songs" },
  hype: { emoji: "🕶️", name: "main character walk", blurb: "walk in like you own the place", hint: "confident, swaggering anthems" },
  "villain-era": { emoji: "😈", name: "villain era", blurb: "for when being nice stopped working", hint: "dark, intense, angry or revenge energy" },
  "punjabi-swag": { emoji: "🚙", name: "windows down, bass up", blurb: "thar energy, loud speakers, zero chill", hint: "punjabi swag, desi hip-hop, car-speaker bass" },
  "road-trip": { emoji: "🛣️", name: "road trip, aux fights included", blurb: "singalongs for the whole gang", hint: "upbeat singalongs for a road trip with friends" },
  chill: { emoji: "🍃", name: "do not disturb, just vibing", blurb: "phone on silent, mind on low", hint: "easygoing, relaxed, low-stress" },
  monsoon: { emoji: "🌧️", name: "monsoon + window seat", blurb: "chai in hand, staring at the rain", hint: "mellow, rainy-day, reflective songs" },
  nostalgic: { emoji: "📼", name: "mummy papa's era bangers", blurb: "the songs that raised you", hint: "old bollywood classics, 90s and 2000s nostalgia" },
  sufi: { emoji: "🕯️", name: "sufi at 2am", blurb: "goosebumps, no thoughts, just soul", hint: "sufi, qawwali, ghazal, deep spiritual vocals" },
  study: { emoji: "📚", name: "exam season survival", blurb: "steady enough to focus, calm enough to not panic", hint: "steady, unobtrusive songs for studying" },
  "lofi-slowed": { emoji: "🎧", name: "slowed + reverb feelings", blurb: "soft beats, softer feelings", hint: "lofi, slowed and reverb style, soft beats" },
  sleep: { emoji: "😴", name: "lights off, phone face down", blurb: "for actually falling asleep this time", hint: "soft, slow, sleepy songs" },
  "feel-good": { emoji: "☀️", name: "happy for no reason", blurb: "instant serotonin, no explanation needed", hint: "bright, happy, uplifting songs" },
  "healing-era": { emoji: "🌱", name: "healing era", blurb: "moving on, glowing up, choosing you", hint: "hopeful, self-love, moving-on songs" },
  summer: { emoji: "🏖️", name: "goa plan that actually happened", blurb: "sun, sand and zero responsibilities", hint: "sunny, beachy, carefree holiday songs" },
  acoustic: { emoji: "🎸", name: "unplugged and a little emotional", blurb: "just a guitar, a voice and your feelings", hint: "stripped-back acoustic guitar or piano songs" },
} as const;

export type VibeId = keyof typeof VIBES;
export const VIBE_IDS = Object.keys(VIBES) as VibeId[];

export type SongVibe = {
  vibes: VibeId[];
  energy: number; // 1 (calm) – 5 (intense)
  mood: number; // 1 (sad/dark) – 5 (happy/bright)
  language: string;
};

export type SongInput = { id: string; title: string; artists: string[]; album: string; tags: string[] };

// v2: new vibe catalogue (v1 labels used the old generic vibes, so they're not reused).
const vibeCache = new JsonCache<SongVibe>("song-vibes-v2");

/** Cached labels for these tracks; songs never labelled are left out. */
export function getCachedVibes(trackIds: string[]) {
  return vibeCache.getMany(trackIds);
}

// ---------- Prompt ----------
// Kept short on purpose: it's sent with every batch, and on Groq's free tier every
// token counts against the per-minute limit. Short answer keys (i/v/e/m/l) also
// cut the output roughly in half.

const SYSTEM_PROMPT = `Label songs with listening "vibes" for a playlist generator.

Vibe ids (use ONLY these, spelled exactly):
${VIBE_IDS.map((id) => `${id}: ${VIBES[id].hint}`).join("\n")}

For each song give: v = 1-3 vibe ids, best first; e = energy 1 (calm) to 5 (intense); m = mood 1 (sad) to 5 (happy); l = main lyric language in English ("Hindi", "Punjabi", "English", "Instrumental"...).
Use what you know about the song and artist. Last.fm listener tags (after #) are strong evidence. Only pick vibes that genuinely fit.

Reply with JSON only, one entry per song, i = the song's number:
{"s":[{"i":0,"v":["chill","monsoon"],"e":2,"m":3,"l":"Hindi"}]}`;

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    s: {
      type: "array",
      items: {
        type: "object",
        properties: {
          i: { type: "integer" },
          v: { type: "array", items: { type: "string", enum: VIBE_IDS } },
          e: { type: "integer" },
          m: { type: "integer" },
          l: { type: "string" },
        },
        required: ["i", "v", "e", "m", "l"],
        additionalProperties: false,
      },
    },
  },
  required: ["s"],
  additionalProperties: false,
};

function buildUserPrompt(songs: SongInput[]) {
  // Short numeric ids keep the prompt small and avoid copy mistakes on long Spotify ids.
  const lines = songs.map((s, i) => {
    const tags = s.tags.length ? ` # ${s.tags.slice(0, 5).join(", ")}` : "";
    return `${i}. ${s.title} — ${s.artists.slice(0, 2).join(", ")}${tags}`;
  });
  return `${songs.length} songs:\n${lines.join("\n")}`;
}

const clamp = (n: unknown) => Math.min(5, Math.max(1, Math.round(Number(n) || 3)));

// Tidy the odd variants models sometimes produce ("Punj Punjabi", "hindi").
function normaliseLanguage(raw: unknown): string {
  if (typeof raw !== "string" || !raw.trim()) return "Unknown";
  const s = raw.trim().toLowerCase();
  const known = ["hindi", "punjabi", "english", "urdu", "instrumental", "haryanvi", "bengali", "tamil", "telugu", "spanish", "korean", "japanese", "arabic"];
  const hit = known.find((k) => s.includes(k));
  if (hit) return hit[0].toUpperCase() + hit.slice(1);
  return raw.trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

type RawRow = { i?: unknown; v?: unknown[]; e?: unknown; m?: unknown; l?: unknown };

/**
 * Read the rows from the AI's answer. If the JSON is broken (e.g. the answer was
 * cut off), fall back to pulling out each complete {...} row so the good ones survive.
 */
function parseRows(text: string): RawRow[] {
  try {
    const parsed = JSON.parse(text) as { s?: RawRow[] };
    if (Array.isArray(parsed.s)) return parsed.s;
  } catch {
    // fall through to row-by-row salvage
  }
  const rows: RawRow[] = [];
  for (const match of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      rows.push(JSON.parse(match[0]));
    } catch {
      // skip a broken row
    }
  }
  return rows;
}

/** Turn an answer into labels for the songs it covers. Songs it missed are simply absent. */
function readLabels(songs: SongInput[], text: string): Record<string, SongVibe> {
  const results: Record<string, SongVibe> = {};
  for (const row of parseRows(text)) {
    const song = songs[Number(row.i)];
    if (!song || !Array.isArray(row.v)) continue;
    const vibes = [...new Set(row.v)].filter((v): v is VibeId => typeof v === "string" && v in VIBES).slice(0, 3);
    if (vibes.length === 0) continue; // all invented or cut off: retry this song
    results[song.id] = { vibes, energy: clamp(row.e), mood: clamp(row.m), language: normaliseLanguage(row.l) };
  }
  return results;
}

// ---------- Providers ----------
// Picked from whichever key is in .env.local, in this order:
//   GROQ_API_KEY (free, fast) → GEMINI_API_KEY (free, often overloaded) → ANTHROPIC_API_KEY (paid).

export type Provider = "groq" | "gemini" | "claude";

export function activeProvider(): Provider {
  if (process.env.GROQ_API_KEY) return "groq";
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.ANTHROPIC_API_KEY) return "claude";
  throw new Error(
    "No AI key found. Add GROQ_API_KEY (free), GEMINI_API_KEY (free) or ANTHROPIC_API_KEY to .env.local and restart the dev server.",
  );
}

/** Thrown when a provider is out of quota or unreachable, so the run can stop early. */
export class AiUnavailableError extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const envList = (name: string) => (process.env[name] ?? "").split(",").map((m) => m.trim()).filter(Boolean);

// ---------- Work queue shared by all workers ----------

const MAX_TRIES = 2; // a song an answer skips gets one more go in the same run

class SongQueue {
  private items: { song: SongInput; tries: number }[];
  finished = 0;

  constructor(songs: SongInput[]) {
    this.items = songs.map((song) => ({ song, tries: 0 }));
  }
  get left() {
    return this.items.length;
  }
  take(n: number) {
    return this.items.splice(0, n);
  }
  /** Put songs back untouched (e.g. after a rate limit): no try is used up. */
  giveBack(batch: { song: SongInput; tries: number }[]) {
    this.items.unshift(...batch);
  }
  /** Songs an answer didn't label: retry once, then give up on them for this run. */
  retryOrDrop(batch: { song: SongInput; tries: number }[]) {
    for (const item of batch) {
      if (item.tries + 1 < MAX_TRIES) this.items.push({ song: item.song, tries: item.tries + 1 });
      else this.finished++;
    }
  }
}

export type LabelResult = { labels: Record<string, SongVibe>; error: string | null };

/**
 * Label every song, calling onProgress(done, total) as batches finish.
 * Labels are cached as they arrive, so an interrupted run loses nothing.
 */
export async function labelAll(songs: SongInput[], onProgress: (done: number, total: number) => void): Promise<LabelResult> {
  const provider = activeProvider();
  const queue = new SongQueue(songs);
  const labels: Record<string, SongVibe> = {};
  let error: string | null = null;
  const started = Date.now();

  const handleAnswer = async (batch: { song: SongInput; tries: number }[], text: string) => {
    const got = readLabels(batch.map((b) => b.song), text);
    Object.assign(labels, got);
    queue.finished += Object.keys(got).length;
    queue.retryOrDrop(batch.filter((b) => !got[b.song.id]));
    await vibeCache.setMany(got);
    onProgress(queue.finished, songs.length);
  };

  const workers: Promise<void>[] =
    provider === "groq"
      ? groqModels().map((model) => groqWorker(model, queue, handleAnswer, (e) => (error ??= e)))
      : Array.from({ length: provider === "claude" ? 3 : 1 }, () =>
          simpleWorker(provider === "claude" ? askClaude : askGemini, provider === "claude" ? 50 : 10, queue, handleAnswer, (e) => (error ??= e)),
        );
  await Promise.all(workers);

  console.log(`Labelled ${Object.keys(labels).length}/${songs.length} songs in ${Math.round((Date.now() - started) / 1000)}s via ${provider}`);
  return { labels, error: queue.left > 0 || Object.keys(labels).length < songs.length ? error : null };
}

type AnswerHandler = (batch: { song: SongInput; tries: number }[], text: string) => Promise<void>;

/** Fixed-size batches, used for Gemini and Claude. */
async function simpleWorker(
  ask: (prompt: string) => Promise<string>,
  size: number,
  queue: SongQueue,
  handleAnswer: AnswerHandler,
  onError: (message: string) => void,
) {
  while (queue.left > 0) {
    const batch = queue.take(size);
    try {
      await handleAnswer(batch, await ask(buildUserPrompt(batch.map((b) => b.song))));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
      if (e instanceof AiUnavailableError) {
        queue.giveBack(batch);
        return; // provider is down or out of quota: stop instead of hammering it
      }
      queue.retryOrDrop(batch);
    }
  }
}

// ---------- Groq: both models in parallel, batches sized to the token budget ----------
//
// Groq's free tier allows ~8,000 tokens per minute *per model*, refilling gradually.
// Each model gets its own worker pulling from the shared queue, so both budgets are
// used at once. Before every request a worker works out how many songs fit in the
// tokens its model has right now (learned from real usage) and sends exactly that many.

const DEFAULT_GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"];
function groqModels() {
  const fromEnv = envList("GROQ_MODEL");
  return fromEnv.length ? fromEnv : DEFAULT_GROQ_MODELS;
}

const MIN_BATCH = 8; // smaller batches waste too much on the repeated instructions
const MAX_BATCH = 45; // bigger answers are more likely to be cut off or go wrong
const SAFETY_TOKENS = 400; // headroom so estimates that run a little low don't hit 429s

type Budget = { limit: number; remaining: number; seenAt: number; fullInMs: number };
const budgets = new Map<string, Budget>();

// Learned from Groq's reported usage; these are just starting guesses.
const estimate = {
  overhead: Math.ceil(SYSTEM_PROMPT.length / 3.5) + 40, // the instructions, sent every time
  perSong: 120, // song line + answer row + a little reasoning
};
const tokensFor = (songs: number) => estimate.overhead + songs * estimate.perSong + SAFETY_TOKENS;

/** Groq reports times like "16.9s", "1m26.4s" or "450ms". Returns milliseconds (0 if unknown). */
function parseGroqDuration(value: string | null | undefined): number {
  if (!value) return 0;
  let ms = 0;
  for (const [, num, unit] of value.matchAll(/([\d.]+)(ms|h|m|s)/g)) {
    const n = Number(num);
    ms += unit === "h" ? n * 3_600_000 : unit === "m" ? n * 60_000 : unit === "s" ? n * 1000 : n;
  }
  return Math.round(ms);
}

function recordBudget(model: string, headers: Headers | undefined) {
  const limit = Number(headers?.get("x-ratelimit-limit-tokens"));
  const remaining = Number(headers?.get("x-ratelimit-remaining-tokens"));
  if (!Number.isFinite(limit) || !Number.isFinite(remaining) || limit <= 0) return;
  budgets.set(model, { limit, remaining, seenAt: Date.now(), fullInMs: parseGroqDuration(headers?.get("x-ratelimit-reset-tokens")) });
}

/** Tokens available right now, assuming the budget refills evenly until it's full. */
function availableTokens(model: string) {
  const b = budgets.get(model);
  if (!b) return 8000; // first request: assume a full free-tier budget
  const elapsed = Date.now() - b.seenAt;
  if (b.fullInMs <= 0 || elapsed >= b.fullInMs) return b.limit;
  return b.remaining + ((b.limit - b.remaining) * elapsed) / b.fullInMs;
}

/** How long until `need` tokens are available (0 if they already are). */
function msUntilAvailable(model: string, need: number) {
  const b = budgets.get(model);
  if (!b || availableTokens(model) >= need) return 0;
  if (need > b.limit) return b.fullInMs; // can't do better than a full budget
  const refillPerMs = (b.limit - b.remaining) / Math.max(b.fullInMs, 1);
  return Math.max(0, Math.ceil((need - b.remaining) / refillPerMs - (Date.now() - b.seenAt)));
}

let groqClient: Groq | null = null;

async function groqWorker(model: string, queue: SongQueue, handleAnswer: AnswerHandler, onError: (message: string) => void) {
  // We handle retries ourselves so a rate limit just means "wait for this model's budget".
  groqClient ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0 });
  const short = model.replace("openai/", "");
  let failuresInARow = 0;

  while (queue.left > 0) {
    // 1. Wait until this model can afford at least a small batch.
    const smallest = Math.min(MIN_BATCH, queue.left);
    const waitMs = msUntilAvailable(model, tokensFor(smallest));
    if (waitMs > 0) {
      console.log(`Groq ${short}: waiting ${Math.ceil(waitMs / 1000)}s for its token budget to refill`);
      await sleep(Math.min(waitMs + 250, 60_000));
      continue;
    }

    // 2. Send as many songs as fit in the tokens available right now.
    const fit = Math.floor((availableTokens(model) - estimate.overhead - SAFETY_TOKENS) / estimate.perSong);
    const batch = queue.take(Math.max(smallest, Math.min(fit, MAX_BATCH)));
    if (batch.length === 0) break;

    const t0 = Date.now();
    let text: string;
    try {
      const { data, response } = await groqClient.chat.completions
        .create({
          model,
          reasoning_effort: "low", // labelling songs doesn't need deep reasoning; saves tokens
          max_completion_tokens: batch.length * 80 + 1500,
          // Plain JSON mode, not strict schema mode: strict mode rejects the whole batch
          // when the model invents one off-list vibe. readLabels() validates instead.
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(batch.map((b) => b.song)) },
          ],
        })
        .withResponse();
      recordBudget(model, response.headers);

      // Learn what a song really costs, so the next batch is sized accurately.
      const used = data.usage?.total_tokens;
      if (used) {
        const perSong = Math.max(40, (used - estimate.overhead) / batch.length);
        estimate.perSong = Math.round(estimate.perSong * 0.5 + perSong * 0.5);
      }
      console.log(
        `Groq ${short}: ${batch.length} songs, ${used ?? "?"} tokens (~${estimate.perSong}/song), ${((Date.now() - t0) / 1000).toFixed(1)}s`,
      );
      text = data.choices[0]?.message?.content ?? "";
      failuresInARow = 0;
    } catch (e) {
      if (!(e instanceof Groq.APIError)) {
        queue.giveBack(batch);
        onError(e instanceof Error ? e.message : String(e));
        return;
      }
      recordBudget(model, e.headers as Headers | undefined);

      // Groq rejected the answer's format but includes what the model wrote: salvage it.
      const failed = (e.error as { error?: { code?: string; failed_generation?: string } } | undefined)?.error;
      if (e.status === 400 && failed?.code === "json_validate_failed" && failed.failed_generation) {
        await handleAnswer(batch, failed.failed_generation);
        continue;
      }

      queue.giveBack(batch);
      const status = e.status ?? 0;
      if (status === 429 || status >= 500) {
        // Rate limited (budget estimate was off, or the daily limit) or Groq hiccuped.
        if (++failuresInARow >= 6) {
          onError("Groq's free-tier limit was reached (possibly the daily limit). Try again later; songs labelled so far are saved.");
          return;
        }
        if (status === 429 && !budgets.get(model)?.fullInMs) {
          budgets.set(model, { limit: 8000, remaining: 0, seenAt: Date.now(), fullInMs: 20_000 });
        }
        const wait = status === 429 ? msUntilAvailable(model, tokensFor(MIN_BATCH)) || 10_000 : 3_000;
        console.warn(`Groq ${short}: ${status === 429 ? "rate limited" : `error ${status}`}; retrying in ${Math.ceil(wait / 1000)}s`);
        await sleep(Math.min(wait + 250, 60_000));
        continue;
      }
      // 401/403/404 etc.: this model (or the key) can't be used. Other workers carry on.
      onError(status === 401 ? "Groq rejected the API key. Check GROQ_API_KEY in .env.local." : `Groq ${model} failed (${status}): ${e.message}`);
      console.warn(`Groq ${short}: stopping (${status})`);
      return;
    }
    await handleAnswer(batch, text);
  }
}

// ---------- Claude ----------

let claudeClient: Anthropic | null = null;
async function askClaude(userPrompt: string): Promise<string> {
  claudeClient ??= new Anthropic();
  const response = await claudeClient.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: userPrompt }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude declined to label this batch.");
  return response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

// ---------- Gemini ----------

// Tried in order. Each model has its own free-tier quota and its own load,
// so when one is overloaded (503) or rate limited (429) the next often works.
const DEFAULT_GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash"];
// Waits between retries on the same model when it's overloaded.
const BUSY_WAITS_MS = [3_000, 8_000, 20_000];

let geminiClient: GoogleGenAI | null = null;
let preferredGeminiModel: string | null = null; // the last model that worked; try it first

async function askGemini(userPrompt: string): Promise<string> {
  geminiClient ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const models = envList("GEMINI_MODEL").length ? envList("GEMINI_MODEL") : DEFAULT_GEMINI_MODELS;
  const order =
    preferredGeminiModel && models.includes(preferredGeminiModel)
      ? [preferredGeminiModel, ...models.filter((m) => m !== preferredGeminiModel)]
      : models;

  let sawRateLimit = false;
  for (const model of order) {
    for (let attempt = 0; attempt <= BUSY_WAITS_MS.length; attempt++) {
      try {
        const response = await geminiClient.models.generateContent({
          model,
          contents: userPrompt,
          config: { systemInstruction: SYSTEM_PROMPT, responseMimeType: "application/json", responseJsonSchema: OUTPUT_SCHEMA },
        });
        const text = response.text;
        if (!text) throw new Error("Gemini returned an empty answer.");
        preferredGeminiModel = model;
        return text;
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        if (status >= 500 && attempt < BUSY_WAITS_MS.length) {
          console.warn(`Gemini ${model} busy (${status}); retrying in ${BUSY_WAITS_MS[attempt] / 1000}s`);
          await sleep(BUSY_WAITS_MS[attempt]);
          continue;
        }
        if (status >= 500 || status === 429 || status === 404 || status === 403) {
          if (status === 429) sawRateLimit = true;
          console.warn(`Gemini ${model} unavailable (${status}); trying the next model`);
          break;
        }
        throw e; // e.g. 400 bad request: a real bug, don't hide it
      }
    }
  }
  throw new AiUnavailableError(
    sawRateLimit
      ? "Gemini's free-tier limit was reached on every model. Wait a few minutes, then re-run. Songs labelled so far are saved."
      : "Gemini's servers are overloaded right now. Wait a few minutes and re-run. Songs labelled so far are saved.",
  );
}
