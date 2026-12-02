import {
  MAX_SOURCE_DURATION,
  MAX_STICKER_DURATION,
  MAX_UPLOAD_BYTES,
  STICKER_TARGET_BYTES,
} from "@/lib/shared/constants";
import type { Health } from "@/lib/shared/types";
import { toolVersion } from "@/lib/server/tools";
import { ensureDataDirs } from "@/lib/server/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let cache: { at: number; value: Health } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < 60_000) {
    return Response.json(cache.value);
  }

  ensureDataDirs();

  const [ffmpeg, ffprobe, ytdlp] = await Promise.all([
    toolVersion("ffmpeg"),
    toolVersion("ffprobe"),
    toolVersion("yt-dlp"),
  ]);

  const value: Health = {
    ok: Boolean(ffmpeg && ffprobe),
    tools: {
      ffmpeg: { ok: Boolean(ffmpeg), version: ffmpeg },
      ffprobe: { ok: Boolean(ffprobe), version: ffprobe },
      ytdlp: { ok: Boolean(ytdlp), version: ytdlp },
    },
    limits: {
      maxSourceDuration: MAX_SOURCE_DURATION,
      maxStickerDuration: MAX_STICKER_DURATION,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      stickerTargetBytes: STICKER_TARGET_BYTES,
    },
  };

  // Solo cacheamos un estado completamente sano: si el usuario instala las
  // herramientas con el servidor arrancado, el siguiente chequeo las detecta.
  if (value.ok && ytdlp) {
    cache = { at: Date.now(), value };
  }

  return Response.json(value);
}
