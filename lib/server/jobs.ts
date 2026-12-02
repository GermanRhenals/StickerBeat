import { randomBytes } from "node:crypto";
import {
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import {
  AUDIO_MIME,
  GIF_MIME,
  MAX_SOUND_STICKER_DURATION,
  MAX_STICKER_DURATION,
  MIN_SELECTION,
  SOUND_STICKER_PACK_NAME,
  SOUND_STICKER_PACK_PUBLISHER,
  STICKER_MIME,
  VIDEO_MIME,
} from "@/lib/shared/constants";
import { clamp } from "@/lib/shared/format";
import type {
  Asset,
  ExportRequest,
  ExportResult,
} from "@/lib/shared/types";
import { JOBS_DIR, MEDIA_DIR, isValidJobId } from "./paths";
import {
  renderClip,
  renderGif,
  renderSoundAudio,
  renderSoundSticker,
  renderSticker,
} from "./ffmpeg";
import { renderLimit } from "./queue";
import { ProcessError } from "./tools";
import {
  buildSoundStickerMetadata,
  buildStickerExif,
  injectWebpExif,
  sha256Base64,
} from "./webp-exif";

export type JobMeta = {
  jobId: string;
  assetId: string;
  createdAt: number;
  duration: number;
  width: number;
  height: number;
  files: Record<string, { bytes: number; mime: string }>;
  warnings: string[];
};

function jobPath(jobId: string): string {
  return path.join(JOBS_DIR, jobId);
}

export async function createExportJob(
  asset: Asset,
  request: ExportRequest
): Promise<ExportResult> {
  const requested = request.end - request.start;
  if (!Number.isFinite(requested) || requested < MIN_SELECTION) {
    throw new ProcessError(
      `Selecciona al menos ${MIN_SELECTION} segundos de video.`,
      "SELECTION_TOO_SHORT"
    );
  }

  const duration = Math.min(MAX_STICKER_DURATION, requested);
  const start = clamp(request.start, 0, Math.max(0, asset.duration - 0.1));
  const focusX = clamp(request.focusX, 0, 1);
  const focusY = clamp(request.focusY, 0, 1);

  return renderLimit(async () => {
    const jobId = randomBytes(8).toString("hex");
    const dir = jobPath(jobId);
    await mkdir(dir, { recursive: true });

    const warnings: string[] = [];
    if (request.end - request.start > MAX_STICKER_DURATION) {
      warnings.push(
        `Recortamos el clip a ${MAX_STICKER_DURATION} s, el máximo de WhatsApp.`
      );
    }
    if (!asset.hasAudio) {
      warnings.push(
        "Este video no tiene audio: el sticker nativo y el clip saldrán en silencio. Puedes añadir un sonido desde WhatsApp."
      );
    } else if (duration > MAX_SOUND_STICKER_DURATION) {
      warnings.push(
        `El sticker con sonido nativo admite hasta ${MAX_SOUND_STICKER_DURATION} s de audio original: la fuente se recorta a ese límite. El WebP y el clip mantienen ${duration} s.`
      );
    }

    try {
      const options = {
        input: path.join(MEDIA_DIR, `${asset.id}.mp4`),
        start,
        duration,
        focusX,
        focusY,
        mode: request.mode,
        output: "",
      };

      const stickerFile = path.join(dir, "sticker.webp");
      const sticker = await renderSticker(
        { ...options, output: stickerFile },
        request.fps ?? 15
      );

      if (sticker.bytes > 500 * 1024) {
        warnings.push(
          `El sticker pesa ${Math.round(sticker.bytes / 1024)} KB (máximo recomendado: 500 KB). Prueba con un clip más corto si WhatsApp lo rechaza.`
        );
      }

      const soundDuration = Math.min(duration, MAX_SOUND_STICKER_DURATION);
      const soundStickerFile = path.join(dir, "sound-sticker.mp4");
      const soundSticker = await renderSoundSticker({
        ...options,
        duration: soundDuration,
        output: soundStickerFile,
      });

      // Par nativo para WhatsApp Web: WebP + Ogg/Opus que WhatsApp une en el mensaje.
      const soundAudioFile = path.join(dir, "sound-sticker.ogg");
      const soundAudio = await renderSoundAudio({
        ...options,
        duration: soundDuration,
        output: soundAudioFile,
        silent: !asset.hasAudio,
      });

      const soundWebpFile = path.join(dir, "sound-sticker.webp");
      let soundWebp: {
        file: string;
        bytes: number;
        width: number;
        height: number;
      };

      if (duration <= MAX_SOUND_STICKER_DURATION + 0.001) {
        // El sticker principal ya dura lo mismo: reutilizarlo evita otra pasada.
        const source = await readFile(stickerFile);
        await writeFile(soundWebpFile, source);
        soundWebp = {
          file: soundWebpFile,
          bytes: source.length,
          width: sticker.width,
          height: sticker.height,
        };
      } else {
        soundWebp = await renderSticker(
          { ...options, duration: soundDuration, output: soundWebpFile },
          request.fps ?? 15
        );
      }

      const audioBytes = await readFile(soundAudioFile);
      const exif = buildStickerExif(
        buildSoundStickerMetadata({
          soundSha256: sha256Base64(audioBytes),
          packName: SOUND_STICKER_PACK_NAME,
          publisher: SOUND_STICKER_PACK_PUBLISHER,
        })
      );
      const soundWebpBytes = injectWebpExif(
        await readFile(soundWebpFile),
        exif,
        { side: soundWebp.width, animated: true }
      );
      await writeFile(soundWebpFile, soundWebpBytes);
      soundWebp.bytes = soundWebpBytes.length;

      if (soundWebp.bytes > 500 * 1024) {
        warnings.push(
          `El WebP del sticker con sonido pesa ${Math.round(
            soundWebp.bytes / 1024
          )} KB (máximo recomendado: 500 KB). Acorta la selección si WhatsApp lo rechaza.`
        );
      }

      const clipFile = path.join(dir, "clip.mp4");
      const clip = await renderClip({ ...options, output: clipFile });

      let gif: { file: string; bytes: number; width: number; height: number } | null =
        null;
      try {
        const gifFile = path.join(dir, "clip.gif");
        gif = await renderGif({ ...options, output: gifFile });
      } catch {
        warnings.push("No se pudo generar el GIF, pero el sticker y el clip están listos.");
      }

      const baseUrl = `/api/output/${jobId}`;
      const result: ExportResult = {
        jobId,
        duration,
        soundSticker: {
          label: "Fuente para sticker con sonido",
          url: `${baseUrl}/sound-sticker.mp4`,
          bytes: soundSticker.bytes,
          mime: VIDEO_MIME,
          ext: "mp4",
          width: soundSticker.width,
          height: soundSticker.height,
          duration: soundDuration,
        },
        soundStickerNative: {
          webp: {
            label: "WebP con audio",
            url: `${baseUrl}/sound-sticker.webp`,
            bytes: soundWebp.bytes,
            mime: STICKER_MIME,
            ext: "webp",
            width: soundWebp.width,
            height: soundWebp.height,
            duration: soundDuration,
          },
          audio: {
            label: "Audio Ogg/Opus",
            url: `${baseUrl}/sound-sticker.ogg`,
            bytes: soundAudio.bytes,
            mime: AUDIO_MIME,
            ext: "ogg",
            width: 0,
            height: 0,
            duration: soundDuration,
          },
          seconds: Math.max(1, Math.round(soundDuration)),
          side: soundWebp.width,
        },
        sticker: {
          label: "Sticker para WhatsApp",
          url: `${baseUrl}/sticker.webp`,
          bytes: sticker.bytes,
          mime: STICKER_MIME,
          ext: "webp",
          width: sticker.width,
          height: sticker.height,
          duration,
        },
        video: {
          label: "Clip con sonido",
          url: `${baseUrl}/clip.mp4`,
          bytes: clip.bytes,
          mime: VIDEO_MIME,
          ext: "mp4",
          width: clip.width,
          height: clip.height,
          duration,
        },
        gif: gif
          ? {
              label: "GIF (sin sonido)",
              url: `${baseUrl}/clip.gif`,
              bytes: gif.bytes,
              mime: GIF_MIME,
              ext: "gif",
              width: gif.width,
              height: gif.height,
              duration,
            }
          : undefined,
        warnings,
      };

      const meta: JobMeta = {
        jobId,
        assetId: asset.id,
        createdAt: Date.now(),
        duration,
        width: sticker.width,
        height: sticker.height,
        files: {
          "sound-sticker.mp4": {
            bytes: soundSticker.bytes,
            mime: VIDEO_MIME,
          },
          "sound-sticker.webp": {
            bytes: soundWebp.bytes,
            mime: STICKER_MIME,
          },
          "sound-sticker.ogg": {
            bytes: soundAudio.bytes,
            mime: AUDIO_MIME,
          },
          "sticker.webp": { bytes: sticker.bytes, mime: STICKER_MIME },
          "clip.mp4": { bytes: clip.bytes, mime: VIDEO_MIME },
          ...(gif
            ? { "clip.gif": { bytes: gif.bytes, mime: GIF_MIME } }
            : {}),
        },
        warnings,
      };

      await writeFile(path.join(dir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
      return result;
    } catch (error) {
      await rm(dir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  });
}

export const OUTPUT_FILES: Record<string, string> = {
  "sound-sticker.mp4": VIDEO_MIME,
  "sound-sticker.webp": STICKER_MIME,
  "sound-sticker.ogg": AUDIO_MIME,
  "sticker.webp": STICKER_MIME,
  "clip.mp4": VIDEO_MIME,
  "clip.gif": GIF_MIME,
};

export async function getJobFile(
  jobId: string,
  file: string
): Promise<{ path: string; size: number } | null> {
  if (!isValidJobId(jobId)) return null;
  if (!Object.prototype.hasOwnProperty.call(OUTPUT_FILES, file)) return null;

  const full = path.join(JOBS_DIR, jobId, file);
  try {
    const info = await stat(full);
    if (!info.isFile()) return null;
    return { path: full, size: info.size };
  } catch {
    return null;
  }
}

export async function readJobMeta(jobId: string): Promise<JobMeta | null> {
  if (!isValidJobId(jobId)) return null;
  try {
    const raw = await readFile(path.join(JOBS_DIR, jobId, "meta.json"), "utf8");
    return JSON.parse(raw) as JobMeta;
  } catch {
    return null;
  }
}
