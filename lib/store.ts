import { promises as fs } from "node:fs";
import path from "node:path";
import { del, get, list, put } from "@vercel/blob";
import type { Story, StorySummary } from "./types";

/**
 * Three places a story can live:
 *  - data/         the local working copy (files)
 *  - Vercel Blob   the hosted working copy (private store), when one is linked
 *  - published/    finished stories bundled with the build, read-only
 */
const DATA = path.join(process.cwd(), "data");
const PUBLISHED = path.join(process.cwd(), "published", "stories");

const ID = /^[a-z0-9-]{4,64}$/;
function assertId(id: string) {
  if (!ID.test(id)) throw new Error("bad id");
}

const BLOB = !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
/** Files cannot be written on Vercel, so without a Blob store the site only reads. */
export const WRITABLE = BLOB || !process.env.VERCEL;

// ---------------------------------------------------------------- backends

async function readRaw(key: string): Promise<Buffer | null> {
  if (BLOB) {
    try {
      // useCache: false so a read right after a write never sees the old copy.
      const res = await get(key, { access: "private", useCache: false });
      if (!res || res.statusCode !== 200) return null;
      return Buffer.from(await new Response(res.stream).arrayBuffer());
    } catch {
      return null;
    }
  }
  try {
    return await fs.readFile(path.join(DATA, key));
  } catch {
    return null;
  }
}

async function writeRaw(key: string, body: Buffer | string, contentType: string) {
  if (BLOB) {
    await put(key, body, { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType });
    return;
  }
  const file = path.join(DATA, key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, body);
  await fs.rename(tmp, file);
}

async function listKeys(prefix: string): Promise<string[]> {
  if (BLOB) {
    const keys: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor });
      keys.push(...page.blobs.map((b) => b.pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return keys;
  }
  try {
    return (await fs.readdir(path.join(DATA, prefix))).map((f) => `${prefix}${f}`);
  } catch {
    return [];
  }
}

async function removePrefix(prefix: string) {
  if (BLOB) {
    const keys = await listKeys(prefix);
    if (keys.length) await del(keys);
    return;
  }
  await fs.rm(path.join(DATA, prefix), { recursive: true, force: true });
}

// ---------------------------------------------------------------- locking

// One queue per story so concurrent requests in this process never interleave writes.
const g = globalThis as unknown as {
  __inkforkLocks?: Map<string, Promise<unknown>>;
  __inkforkFlights?: Map<string, Promise<unknown>>;
};
const locks = (g.__inkforkLocks ??= new Map());
const flights = (g.__inkforkFlights ??= new Map());

export function withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(id) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    id,
    next.catch(() => {}),
  );
  return next;
}

/** Collapse identical in-flight work (two clicks on one choice, two loads of one image). */
export function singleFlight<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const running = flights.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = fn().finally(() => flights.delete(key));
  flights.set(key, p);
  return p;
}

// ---------------------------------------------------------------- stories

export async function readStory(id: string): Promise<Story | null> {
  assertId(id);
  // The working copy wins; the published copy is what a fresh hosted build has.
  const raw = await readRaw(`stories/${id}.json`);
  if (raw) return JSON.parse(raw.toString("utf8"));
  try {
    return JSON.parse(await fs.readFile(path.join(PUBLISHED, `${id}.json`), "utf8"));
  } catch {
    return null;
  }
}

const writeStory = (story: Story) =>
  writeRaw(`stories/${story.id}.json`, JSON.stringify(story), "application/json");

export function createStory(story: Story) {
  assertId(story.id);
  return withLock(story.id, () => writeStory(story));
}

/** Read, mutate, write under the story's lock. */
export function updateStory(id: string, fn: (s: Story) => void): Promise<Story> {
  return withLock(id, async () => {
    const story = await readStory(id);
    if (!story) throw new Error("story not found");
    fn(story);
    // A published story that gets edited becomes a working copy again.
    delete story.published;
    story.updatedAt = new Date().toISOString();
    await writeStory(story);
    return story;
  });
}

/** An inquiry has no root scene, so its shelf picture is the small copy of its first page. */
function coverOf(s: Story): string | undefined {
  const q = s.inquiry;
  const first = q?.scenes?.[q.start];
  const frame = first && "frames" in first ? first.frames?.[0] : undefined;
  const key = frame?.pic ?? frame?.art;
  const src = key ? q?.pictures?.[key]?.src : undefined;
  return src?.replace(/\/(frames|painted)\/[^/]+$/, `/thumbs/${key}.webp`);
}

export async function listStories(): Promise<StorySummary[]> {
  const ids = new Set<string>();
  for (const key of await listKeys("stories/")) {
    if (key.endsWith(".json")) ids.add(path.basename(key, ".json"));
  }
  try {
    for (const f of await fs.readdir(PUBLISHED)) if (f.endsWith(".json")) ids.add(f.slice(0, -5));
  } catch {}

  const stories = await Promise.all([...ids].map((id) => readStory(id).catch(() => null)));
  return stories
    .filter((s): s is Story => !!s)
    .map((s) => ({
      id: s.id,
      status: s.status,
      progress: s.progress,
      title: s.title,
      logline: s.logline,
      style: s.style,
      createdAt: s.createdAt,
      rootId: s.rootId,
      published: s.published,
      format: s.format,
      art: s.art,
      cover: coverOf(s),
      nodeCount: Object.keys(s.nodes).length,
      sourceTitle: s.source.title,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deleteStory(id: string) {
  assertId(id);
  if (BLOB) {
    await del([`stories/${id}.json`, `sources/${id}.txt`]).catch(() => {});
  } else {
    await fs.rm(path.join(DATA, "stories", `${id}.json`), { force: true });
    await fs.rm(path.join(DATA, "sources", `${id}.txt`), { force: true });
  }
  await removePrefix(`images/${id}/`);
}

/** Throw a story's pictures away so they are drawn again. */
export async function clearImages(id: string) {
  assertId(id);
  await removePrefix(`images/${id}/`);
}

export function writeSource(id: string, text: string) {
  assertId(id);
  return writeRaw(`sources/${id}.txt`, text, "text/plain; charset=utf-8");
}

export async function readSource(id: string): Promise<string | null> {
  assertId(id);
  return (await readRaw(`sources/${id}.txt`))?.toString("utf8") ?? null;
}

export function readImage(storyId: string, nodeId: string): Promise<Buffer | null> {
  assertId(storyId);
  assertId(nodeId);
  return readRaw(`images/${storyId}/${nodeId}.png`);
}

export function writeImage(storyId: string, nodeId: string, png: Buffer) {
  assertId(storyId);
  assertId(nodeId);
  return writeRaw(`images/${storyId}/${nodeId}.png`, png, "image/png");
}
