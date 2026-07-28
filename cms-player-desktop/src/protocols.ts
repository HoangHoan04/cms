import { protocol } from "electron";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import {
  APP_SCHEME,
  MEDIA_SCHEME,
  getMediaDir,
  getRuntimeConfigOverridePath,
  getWebDir,
} from "./paths";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".ts": "video/mp2t",
  ".m3u8": "application/vnd.apple.mpegurl",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
};

function mimeFor(filePath: string): string {
  return (
    MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream"
  );
}

function resolveWithinRoot(root: string, pathname: string): string | null {
  const decoded = decodeURIComponent(pathname).replace(/^\/+/, "");
  const candidate = resolve(root, normalize(decoded));
  const rootWithSep = resolve(root) + sep;
  return candidate.startsWith(rootWithSep) ? candidate : null;
}

function toWebStream(stream: Readable): ReadableStream<Uint8Array> {
  return Readable.toWeb(stream) as unknown as ReadableStream<Uint8Array>;
}

async function serveFile(
  filePath: string,
  request: Request,
): Promise<Response> {
  let size: number;
  try {
    const info = await stat(filePath);
    if (!info.isFile()) throw new Error("Không phải file");
    size = info.size;
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const contentType = mimeFor(filePath);
  const rangeHeader = request.headers.get("Range");
  const match = rangeHeader ? /bytes=(\d*)-(\d*)/.exec(rangeHeader) : null;

  if (match) {
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;

    if (Number.isNaN(start) || start > end || start >= size) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${size}` },
      });
    }

    return new Response(
      toWebStream(createReadStream(filePath, { start, end })),
      {
        status: 206,
        headers: {
          "Content-Type": contentType,
          "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Accept-Ranges": "bytes",
        },
      },
    );
  }

  return new Response(toWebStream(createReadStream(filePath)), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
    },
  });
}

export function registerPrivilegedSchemes() {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
      },
    },
  ]);
}

export function registerProtocolHandlers() {
  protocol.handle(APP_SCHEME, async (request) => {
    const { pathname } = new URL(request.url);

    if (pathname === "/runtime-config.json") {
      const override = getRuntimeConfigOverridePath();
      try {
        await stat(override);
        return serveFile(override, request);
      } catch {
        //! Chưa ghi đè thì dùng bản mặc định trong gói
      }
    }

    const webDir = getWebDir();
    const target =
      pathname === "/" || pathname === ""
        ? join(webDir, "index.html")
        : resolveWithinRoot(webDir, pathname);

    if (!target) return new Response("Forbidden", { status: 403 });
    return serveFile(target, request);
  });

  protocol.handle(MEDIA_SCHEME, async (request) => {
    const { pathname } = new URL(request.url);
    const target = resolveWithinRoot(getMediaDir(), pathname);

    if (!target) return new Response("Forbidden", { status: 403 });
    return serveFile(target, request);
  });
}
