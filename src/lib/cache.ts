// A small key-value cache so we never pay twice (Last.fm calls, AI tokens)
// for the same song.
// - Deployed: Upstash Redis, one hash per cache name, shared by every user and
//   every serverless instance. Enabled when the Upstash env vars are set.
// - Local dev without those vars: JSON files in .cache/.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";

// Vercel's Upstash integration names them KV_REST_API_*; Upstash's own console uses UPSTASH_REDIS_REST_*.
const redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

/** Fields per HMGET call, to keep each request small. */
const READ_CHUNK = 500;

const CACHE_DIR = path.join(process.cwd(), ".cache");

export class JsonCache<T> {
  // File backend: the whole file, loaded once.
  private data: Record<string, T> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly name: string) {}

  private get redisKey() {
    return `unshuffle:${this.name}`;
  }

  private get file() {
    return path.join(CACHE_DIR, `${this.name}.json`);
  }

  private async load(): Promise<Record<string, T>> {
    if (this.data) return this.data;
    try {
      this.data = JSON.parse(await readFile(this.file, "utf8"));
    } catch {
      this.data = {};
    }
    return this.data!;
  }

  async get(key: string): Promise<T | undefined> {
    if (redis) return (await redis.hget<T>(this.redisKey, key)) ?? undefined;
    return (await this.load())[key];
  }

  /** Look up many keys at once. Missing keys are left out of the result. */
  async getMany(keys: string[]): Promise<Record<string, T>> {
    const found: Record<string, T> = {};
    if (keys.length === 0) return found;
    if (redis) {
      for (let i = 0; i < keys.length; i += READ_CHUNK) {
        const chunk = keys.slice(i, i + READ_CHUNK);
        const values = await redis.hmget<Record<string, T | null>>(this.redisKey, ...chunk);
        for (const [k, v] of Object.entries(values ?? {})) if (v != null) found[k] = v;
      }
      return found;
    }
    const data = await this.load();
    for (const k of keys) if (data[k] !== undefined) found[k] = data[k];
    return found;
  }

  async setMany(entries: Record<string, T>) {
    if (Object.keys(entries).length === 0) return;
    if (redis) {
      await redis.hset(this.redisKey, entries);
      return;
    }
    const data = await this.load();
    Object.assign(data, entries);
    // Serialise writes so concurrent batches don't clobber each other.
    this.writeQueue = this.writeQueue.then(async () => {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(this.file, JSON.stringify(data));
    });
    await this.writeQueue;
  }
}

/** Run `fn` over items with at most `limit` in flight at once. */
export async function mapLimit<I, O>(items: I[], limit: number, fn: (item: I, index: number) => Promise<O>) {
  const results = new Array<O>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
