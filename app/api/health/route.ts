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

/**
 * `yt-dlp --version` puede tardar decenas de segundos en una CPU pequeña.
 * Lo comprobamos en segundo plano y respondemos de inmediato: el health check
 * del hosting no debe depender de un proceso externo lento.
 */
let ytdlpCheck: { at: number; version?: string } | null = null;
let ytdlpPending: Promise<void> | null = null;

function refreshYtDlp(): void {
  if (ytdlpPending) return;
  ytdlpPending = toolVersion("yt-dlp")
    .then((version) => {
      ytdlpCheck = { at: Date.now(), version };
    })
    .catch(() => {
      ytdlpCheck = { at: Date.now(), version: undefined };
    })
    .finally(() => {
      ytdlpPending = null;
    });
}

export async function GET() {
  ensureDataDirs();

  if (!ytdlpCheck || Date.now() - ytdlpCheck.at > 60_000) {
    void refreshYtDlp();
  }

  const [ffmpeg, ffprobe] = await Promise.all([
    toolVersion("ffmpeg"),
    toolVersion("ffprobe"),
  ]);

  const ytdlp = ytdlpCheck?.version;
  const ytdlpChecked = Boolean(ytdlpCheck);

  const value: Health = {
    ok: Boolean(ffmpeg && ffprobe),
    tools: {
      ffmpeg: { ok: Boolean(ffmpeg), version: ffmpeg },
      ffprobe: { ok: Boolean(ffprobe), version: ffprobe },
      ytdlp: {
        // Antes de la primera comprobación no bloqueamos la respuesta.
        ok: ytdlpChecked ? Boolean(ytdlp) : true,
        version: ytdlp,
      },
    },
    limits: {
      maxSourceDuration: MAX_SOURCE_DURATION,
      maxStickerDuration: MAX_STICKER_DURATION,
      maxUploadBytes: MAX_UPLOAD_BYTES,
      stickerTargetBytes: STICKER_TARGET_BYTES,
    },
  };

  return Response.json(value);
}
