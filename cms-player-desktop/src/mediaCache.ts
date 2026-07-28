import { net } from "electron";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { extname, join } from "node:path";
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
}

type MediaIndex = Record<string, IndexEntry>;

const INDEX_FILE = "index.json";

let indexCache: MediaIndex | null = null;
let writeQueue: Promise<unknown> = Promise.resolve();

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

/** Ghi tuần tự để nhiều lượt tải song song không đè mất mục lục của nhau. */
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

export async function lookupMedia(media: MediaRef): Promise<CachedMedia | null> {
  const index = await readIndex();
  const entry = index[media.id];
  if (!entry) return null;

  try {
    await stat(join(getMediaDir(), entry.file));
  } catch {
    // Mục lục còn nhưng file đã mất, coi như chưa có cache
    delete index[media.id];
    await persistIndex();
    return null;
  }

  return {
    url: toMediaUrl(entry.file),
    checksumMatches: entry.checksum === media.checksum,
  };
}

export async function downloadMedia(media: MediaRef): Promise<string> {
  const dir = await ensureMediaDir();
  const fileName = fileNameFor(media);
  const finalPath = join(dir, fileName);
  const tempPath = `${finalPath}.part`;

  const response = await net.fetch(media.url);
  if (!response.ok || !response.body) {
    throw new Error(`Tải media thất bại: HTTP ${response.status}`);
  }

  // Ghi ra file tạm rồi mới đổi tên, tránh để lại file hỏng khi mất điện giữa chừng
  await pipeline(
    Readable.fromWeb(response.body as never),
    createWriteStream(tempPath),
  );
  await rm(finalPath, { force: true });
  await rename(tempPath, finalPath);

  const info = await stat(finalPath);
  const index = await readIndex();
  index[media.id] = {
    file: fileName,
    checksum: media.checksum,
    size: info.size,
    cachedAt: Date.now(),
  };
  await persistIndex();

  return toMediaUrl(fileName);
}

export async function clearMediaCache(): Promise<void> {
  const dir = getMediaDir();
  await rm(dir, { recursive: true, force: true });
  indexCache = {};
  await ensureMediaDir();
}

export async function getMediaCacheSizeMb(): Promise<number> {
  const index = await readIndex();
  const bytes = Object.values(index).reduce((sum, e) => sum + (e.size || 0), 0);
  return Math.round(bytes / (1024 * 1024));
}
