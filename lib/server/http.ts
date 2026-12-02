import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

export type ServeOptions = {
  contentType: string;
  downloadName?: string;
  cacheControl?: string;
  /** Permite que la extensión de navegador lea el archivo desde otro origen. */
  cors?: boolean;
};

function contentDisposition(name?: string): string {
  if (!name) return "inline";
  const safe = name.replace(/["\\\r\n]/g, "_");
  return `attachment; filename="${safe}"`;
}

/**
 * Sirve un archivo con soporte de HTTP Range (necesario para hacer seek
 * en el <video> del navegador).
 */
export function serveFile(
  request: Request,
  file: string,
  size: number,
  options: ServeOptions
): Response {
  const headers = new Headers({
    "Content-Type": options.contentType,
    "Accept-Ranges": "bytes",
    "Content-Disposition": contentDisposition(options.downloadName),
    "Cache-Control": options.cacheControl ?? "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });

  if (options.cors) {
    headers.set("Access-Control-Allow-Origin", "*");
    headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Range");
  }

  const isHead = request.method === "HEAD";
  const range = request.headers.get("range");

  if (!range || isHead) {
    headers.set("Content-Length", String(size));
    if (isHead) return new Response(null, { status: 200, headers });
    const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;
    return new Response(stream, { status: 200, headers });
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  const [, rawStart, rawEnd] = match;
  let start: number;
  let end: number;

  if (!rawStart && rawEnd) {
    // Sufijo: últimos N bytes.
    const suffix = Number(rawEnd);
    if (!Number.isFinite(suffix) || suffix <= 0) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : size - 1;
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= size ||
    start > end
  ) {
    headers.set("Content-Range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }

  end = Math.min(end, size - 1);
  const chunkSize = end - start + 1;

  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(chunkSize));
  headers.set("Cache-Control", "private, max-age=3600");

  if (isHead) return new Response(null, { status: 206, headers });

  const stream = Readable.toWeb(
    createReadStream(file, { start, end })
  ) as ReadableStream;

  return new Response(stream, { status: 206, headers });
}
