// A tiny JSON-file cache so we never pay twice (Last.fm calls, Claude tokens)
// for the same song. Fine for local development; swap for a real database
// (Postgres, Supabase, …) before deploying, since serverless disks are temporary.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const CACHE_DIR = path.join(process.cwd(), ".cache");

export class JsonCache<T> {
  private data: Record<string, T> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly name: string) {}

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
    return (await this.load())[key];
  }

  async setMany(entries: Record<string, T>) {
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
