import { net } from "electron";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { Readable } from "node:stream";
import { MEDIA_HOST, MEDIA_SCHEME, getMediaDir } from "./paths";

export interface MediaRef {
  id: string;
  url: string;
  checksum: string;
}

export interface CachedMedia {
  url: string;
  checksumMatches: boolean;
}

interface IndexEntry {
  file: string;
  checksum: string;
  size: number;
  cachedAt: number;
  lastAccessedAt?: number;
  sourceUrl?: string;
}

type MediaIndex = Record<string, IndexEntry>;

const INDEX_FILE = "index.json";
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024 * 1024;

let indexCache: MediaIndex | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();
let maxBytes = DEFAULT_MAX_BYTES;

async function ensureMediaDir(): Promise<string> {
  const dir = getMediaDir();
  await mkdir(dir, { recursive: true });
  return dir;
}

async function readIndex(): Promise<MediaIndex> {
  if (indexCache) return indexCache;

  try {
    const dir = await ensureMediaDir();
    const raw = await readFile(join(dir, INDEX_FILE), "utf8");
    indexCache = JSON.parse(raw) as MediaIndex;
  } catch {
    indexCache = {};
  }

  return indexCache;
}

function persistIndex(): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    const dir = await ensureMediaDir();
    await writeFile(
      join(dir, INDEX_FILE),
      JSON.stringify(indexCache ?? {}, null, 2),
      "utf8",
    );
  });
  return writeQueue as Promise<void>;
}

function toMediaUrl(fileName: string): string {
  return `${MEDIA_SCHEME}://${MEDIA_HOST}/${encodeURIComponent(fileName)}`;
}

function fileNameFor(media: MediaRef): string {
  let extension = "";
  try {
    extension = extname(new URL(media.url).pathname).toLowerCase();
  } catch {
    extension = "";
  }
  return `${media.id}${extension}`;
}

function totalBytes(index: MediaIndex): number {
  return Object.values(index).reduce((sum, e) => sum + (e.size || 0), 0);
}

async function evictIfNeeded(
  index: MediaIndex,
  neededBytes: number,
  protectId?: string,
): Promise<void> {
  let total = totalBytes(index);
  if (total + neededBytes <= maxBytes) return;

  const candidates = Object.entries(index)
    .filter(([id]) => id !== protectId)
    .map(([id, entry]) => ({
      id,
      entry,
      last: entry.lastAccessedAt ?? entry.cachedAt ?? 0,
    }))
    .sort((a, b) => a.last - b.last);

  for (const c of candidates) {
    if (total + neededBytes <= maxBytes) break;
    try {
      await rm(join(getMediaDir(), c.entry.file), { force: true });
    } catch {
      //! ignore */
    }
    total -= c.entry.size || 0;
    delete index[c.id];
  }
  await persistIndex();
}

export async function lookupMedia(
  media: MediaRef,
): Promise<CachedMedia | null> {
  const index = await readIndex();
  const entry = index[media.id];
  if (!entry) return null;

  try {
    const info = await stat(join(getMediaDir(), entry.file));
    if (info.size <= 0) throw new Error("empty");
  } catch {
    delete index[media.id];
    await persistIndex();
    return null;
  }

  entry.lastAccessedAt = Date.now();
  await persistIndex();

  const expected = (media.checksum || "").trim();
  const stored = (entry.checksum || "").trim();
  const checksumMatches =
    !expected || !stored || stored.toLowerCase() === expected.toLowerCase();

  return {
    url: toMediaUrl(entry.file),
    checksumMatches,
  };
}

export async function downloadMedia(media: MediaRef): Promise<string> {
  const dir = await ensureMediaDir();
  const fileName = fileNameFor(media);
  const finalPath = join(dir, fileName);
  const tempPath = `${finalPath}.part`;

  let existing = 0;
  try {
    existing = (await stat(tempPath)).size;
  } catch {
    existing = 0;
  }

  const headers: Record<string, string> = {};
  if (existing > 0) headers.Range = `bytes=${existing}-`;

  const response = await net.fetch(media.url, { headers });
  if (!response.ok || !response.body) {
    throw new Error(`Tải media thất bại: HTTP ${response.status}`);
  }

  const resumed = existing > 0 && response.status === 206;
  if (existing > 0 && response.status === 200) {
    await rm(tempPath, { force: true });
    existing = 0;
  }

  const etag = response.headers.get("etag")?.replaceAll('"', "") ?? "";
  const lastModified = response.headers.get("last-modified") ?? "";
  const hash = createHash("sha256");

  if (resumed) {
    await new Promise<void>((resolve, reject) => {
      const stream = createReadStream(tempPath);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("error", reject);
      stream.on("end", () => resolve());
    });
  }

  const out = createWriteStream(tempPath, { flags: resumed ? "a" : "w" });
  const body = Readable.fromWeb(response.body as never);
  await new Promise<void>((resolve, reject) => {
    body.on("data", (chunk: Buffer) => {
      hash.update(chunk);
      if (!out.write(chunk)) body.pause();
    });
    out.on("drain", () => body.resume());
    body.on("error", reject);
    out.on("error", reject);
    body.on("end", () => {
      out.end();
    });
    out.on("finish", () => resolve());
  });

  const tempInfo = await stat(tempPath);
  if (tempInfo.size <= 0) {
    await rm(tempPath, { force: true });
    throw new Error("File tải về rỗng");
  }

  const actual = hash.digest("hex");
  const expected = (media.checksum || "").trim();
  if (expected && actual.toLowerCase() !== expected.toLowerCase()) {
    await rm(tempPath, { force: true });
    throw new Error("Checksum không khớp sau khi tải media");
  }

  const storedChecksum = expected
    ? expected
    : etag
      ? `etag:${etag}`
      : lastModified
        ? `lm:${lastModified}`
        : `size:${tempInfo.size}`;

  const index = await readIndex();
  await evictIfNeeded(index, tempInfo.size, media.id);

  await rm(finalPath, { force: true });
  await rename(tempPath, finalPath);

  const info = await stat(finalPath);
  index[media.id] = {
    file: fileName,
    checksum: storedChecksum,
    size: info.size,
    cachedAt: Date.now(),
    lastAccessedAt: Date.now(),
    sourceUrl: media.url,
  };
  await persistIndex();

  return toMediaUrl(fileName);
}

export async function invalidateMedia(mediaId: string): Promise<void> {
  const index = await readIndex();
  const entry = index[mediaId];
  if (!entry) return;
  try {
    await rm(join(getMediaDir(), entry.file), { force: true });
  } catch {
    //! ignore
  }
  delete index[mediaId];
  await persistIndex();
}

export async function clearMediaCache(): Promise<void> {
  const dir = getMediaDir();
  await rm(dir, { recursive: true, force: true });
  indexCache = {};
  await ensureMediaDir();
}

export async function getMediaCacheSizeMb(): Promise<number> {
  const index = await readIndex();
  const bytes = totalBytes(index);
  return Math.round(bytes / (1024 * 1024));
}
