import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
  stat,
} from "node:fs/promises";
import path from "node:path";
import {
  MAX_SOURCE_DURATION,
  MAX_UPLOAD_BYTES,
} from "@/lib/shared/constants";
import type { Asset, PublicAsset } from "@/lib/shared/types";
import { slugify } from "@/lib/shared/format";
import {
  ASSETS_DIR,
  MEDIA_DIR,
  THUMB_DIR,
  TMP_DIR,
  ensureDataDirs,
  isValidId,
} from "./paths";
import { probeMedia, type ProbeResult } from "./probe";
import { runProcess, toolPath, ProcessError } from "./tools";
import { downloadVideo, getVideoInfo, normalizeVideoUrl } from "./ytdlp";
import { downloadLimit } from "./queue";

const EXE = process.platform === "win32" ? ".exe" : "";

function newId(): string {
  return randomBytes(8).toString("hex");
}

async function ensureDirs() {
  ensureDataDirs();
}

function mediaPath(id: string): string {
  return path.join(MEDIA_DIR, `${id}.mp4`);
}

function thumbPath(id: string): string {
  return path.join(THUMB_DIR, `${id}.jpg`);
}

function assetPath(id: string): string {
  return path.join(ASSETS_DIR, `${id}.json`);
}

async function saveAsset(asset: Asset): Promise<void> {
  const target = assetPath(asset.id);
  const tmp = `${target}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(asset, null, 2), "utf8");
  await rename(tmp, target);
}

export async function getAsset(id: string): Promise<Asset | null> {
  if (!isValidId(id)) return null;
  try {
    const raw = await readFile(assetPath(id), "utf8");
    const asset = JSON.parse(raw) as Asset;
    if (!existsSync(mediaPath(id))) return null;
    return asset;
  } catch {
    return null;
  }
}

export function toPublicAsset(asset: Asset): PublicAsset {
  return {
    ...asset,
    src: `/api/media/${asset.id}`,
    poster: existsSync(thumbPath(asset.id))
      ? `/api/thumb/${asset.id}`
      : undefined,
  };
}

/**
 * Deja el video en un MP4 H.264/AAC reproducible en cualquier navegador.
 * Si ya es compatible, solo remuxea para añadir faststart.
 */
async function makePlayable(
  input: string,
  output: string,
  probe: ProbeResult
): Promise<void> {
  const compatibleVideo = probe.videoCodec === "h264";
  const compatibleAudio = !probe.hasAudio || probe.audioCodec === "aac";

  if (compatibleVideo && compatibleAudio) {
    await runProcess(
      toolPath("ffmpeg"),
      [
        "-y",
        "-i",
        input,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-c",
        "copy",
        "-movflags",
        "+faststart",
        output,
      ],
      { timeoutMs: 5 * 60_000 }
    );
    return;
  }

  const args = ["-y", "-i", input, "-map", "0:v:0", "-map", "0:a:0?"];

  if (compatibleVideo) {
    args.push("-c:v", "copy");
  } else {
    args.push(
      "-vf",
      "scale=w='if(gte(iw,ih),min(1280,iw),-2)':h='if(gte(iw,ih),-2,min(1280,ih))',fps=30",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "25",
      "-pix_fmt",
      "yuv420p"
    );
  }

  if (compatibleAudio) {
    args.push("-c:a", "copy");
  } else if (probe.hasAudio) {
    args.push("-c:a", "aac", "-b:a", "128k");
  }

  args.push("-movflags", "+faststart", output);
  await runProcess(toolPath("ffmpeg"), args, { timeoutMs: 20 * 60_000 });
}

async function makeThumbnail(
  video: string,
  id: string,
  duration: number
): Promise<void> {
  try {
    const seek = Math.min(Math.max(duration * 0.15, 0.1), 3);
    await runProcess(
      toolPath("ffmpeg"),
      [
        "-y",
        "-ss",
        seek.toFixed(2),
        "-i",
        video,
        "-frames:v",
        "1",
        "-vf",
        "scale='min(640,iw)':-2",
        "-q:v",
        "4",
        thumbPath(id),
      ],
      { timeoutMs: 60_000 }
    );
  } catch {
    // El poster es opcional; no bloquea la creación del asset.
  }
}

function assertDuration(duration: number): void {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new ProcessError("No se pudo leer la duración del video.", "NO_DURATION");
  }
  if (duration > MAX_SOURCE_DURATION) {
    throw new ProcessError(
      `El video dura ${Math.round(duration / 60)} min. El máximo es ${Math.round(
        MAX_SOURCE_DURATION / 60
      )} min.`,
      "TOO_LONG"
    );
  }
}

export async function createAssetFromUrl(input: string): Promise<Asset> {
  await ensureDirs();
  const url = normalizeVideoUrl(input);

  return downloadLimit(async () => {
    const id = newId();
    const tmpDir = path.join(TMP_DIR, id);
    await mkdir(tmpDir, { recursive: true });

    try {
      const info = await getVideoInfo(url);

      if (info.is_live || info.live_status === "is_live") {
        throw new ProcessError(
          "No se pueden usar transmisiones en vivo. Espera a que termine el video.",
          "LIVE"
        );
      }
      if (info.live_status === "is_upcoming") {
        throw new ProcessError("El video todavía no está disponible.", "UPCOMING");
      }
      if (info.duration) assertDuration(info.duration);

      const downloaded = await downloadVideo(url, tmpDir);
      const probe = await probeMedia(downloaded);
      assertDuration(probe.duration);

      const output = mediaPath(id);
      await makePlayable(downloaded, output, probe);
      await makeThumbnail(output, id, probe.duration);

      const asset: Asset = {
        id,
        kind: "url",
        title: (info.title || "Video sin título").slice(0, 140),
        author: (info.uploader || info.channel || undefined)?.slice(0, 100),
        duration: probe.duration,
        width: probe.width,
        height: probe.height,
        hasAudio: probe.hasAudio,
        sourceUrl: info.webpage_url || url.toString(),
        createdAt: Date.now(),
      };
      await saveAsset(asset);
      return asset;
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

export async function createAssetFromUpload(
  file: File
): Promise<Asset> {
  await ensureDirs();

  if (!file || file.size === 0) {
    throw new ProcessError("El archivo está vacío.", "EMPTY_FILE");
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ProcessError(
      `El archivo supera el máximo de ${Math.round(
        MAX_UPLOAD_BYTES / 1024 / 1024
      )} MB.`,
      "TOO_LARGE"
    );
  }

  const name = file.name || "video.mp4";
  const ext = path.extname(name).toLowerCase();
  const allowedExt = [".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi", ".ogv"];
  if (!file.type.startsWith("video/") && !allowedExt.includes(ext)) {
    throw new ProcessError(
      "El archivo debe ser un video (MP4, MOV, WebM…).",
      "NOT_VIDEO"
    );
  }

  return downloadLimit(async () => {
    const id = newId();
    const tmpDir = path.join(TMP_DIR, id);
    await mkdir(tmpDir, { recursive: true });
    const input = path.join(tmpDir, `upload${ext || ".mp4"}`);

    try {
      const buffer = Buffer.from(await file.arrayBuffer());
      await writeFile(input, buffer);

      const probe = await probeMedia(input);
      assertDuration(probe.duration);

      const output = mediaPath(id);
      await makePlayable(input, output, probe);
      await makeThumbnail(output, id, probe.duration);

      const asset: Asset = {
        id,
        kind: "upload",
        title: path.basename(name, ext) || "Video subido",
        duration: probe.duration,
        width: probe.width,
        height: probe.height,
        hasAudio: probe.hasAudio,
        createdAt: Date.now(),
      };
      await saveAsset(asset);
      return asset;
    } finally {
      await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

export async function mediaFileInfo(
  id: string
): Promise<{ file: string; size: number } | null> {
  if (!isValidId(id)) return null;
  const file = mediaPath(id);
  try {
    const info = await stat(file);
    return { file, size: info.size };
  } catch {
    return null;
  }
}

export function getMediaPath(id: string): string {
  return mediaPath(id);
}

export function getThumbPath(id: string): string {
  return thumbPath(id);
}

export { slugify };
