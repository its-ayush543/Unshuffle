// One-off: copy the local .cache/*.json files into Upstash Redis, so the
// deployed app starts with every song you've already labelled.
// Usage: put the Upstash URL and token in .env.local, then run  npm run upload-cache
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Redis } from "@upstash/redis";

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
if (!url || !token) {
  console.error("Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN in .env.local first.");
  process.exit(1);
}
const redis = new Redis({ url, token });

const dir = path.join(process.cwd(), ".cache");
const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
if (files.length === 0) console.log("No files in .cache/, nothing to upload.");

for (const file of files) {
  const name = file.replace(/\.json$/, "");
  const entries = Object.entries(JSON.parse(await readFile(path.join(dir, file), "utf8")));
  for (let i = 0; i < entries.length; i += 200) {
    await redis.hset(`unshuffle:${name}`, Object.fromEntries(entries.slice(i, i + 200)));
  }
  console.log(`${name}: uploaded ${entries.length} entries`);
}
