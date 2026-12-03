import { stat } from "node:fs/promises";
import {
  GIF_SIZE,
  SOUND_STICKER_SIZE,
  STICKER_SIZE,
  STICKER_TARGET_BYTES,
  VIDEO_SIZE,
} from "@/lib/shared/constants";
import type { CropMode } from "@/lib/shared/types";
import { runProcess, toolPath } from "./tools";

export type RenderOptions = {
  input: string;
  output: string;
  start: number;
  duration: number;
  focusX: number;
  focusY: number;
  mode: CropMode;
};

function num(value: number): string {
  return value.toFixed(4);
}

/**
 * En hostings con muy poca CPU (por ejemplo el plan gratuito de Render),
 * limitar los hilos de ffmpeg reduce el consumo y evita que el proceso
 * sature al servidor Node. Sin la variable, ffmpeg usa sus valores por defecto.
 */
function resourceArgs(): string[] {
  const threads = process.env.STICKERBEAT_FFMPEG_THREADS?.trim();
  if (!threads) return [];
  return ["-filter_threads", threads, "-threads", threads];
}

function squareFilter(
  size: number,
  mode: CropMode,
  focusX: number,
  focusY: number,
  fps: number,
  alpha: boolean
): string {
  const fpsPart = `fps=${fps}`;
  if (mode === "fit") {
    const pad = alpha
      ? `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`
      : `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=black`;
    return [
      fpsPart,
      `scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=lanczos`,
      ...(alpha ? ["format=rgba"] : []),
      pad,
      ...(alpha ? ["format=rgba"] : []),
    ].join(",");
  }

  return [
    fpsPart,
    `scale=${size}:${size}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${size}:${size}:(iw-ow)*${num(focusX)}:(ih-oh)*${num(focusY)}`,
    ...(alpha ? ["format=rgba"] : []),
  ].join(",");
}

export type StickerRender = {
  file: string;
  bytes: number;
  width: number;
  height: number;
  fps: number;
  attempts: number;
};

/** Genera un WebP animado y baja calidad/fps hasta acercarse al límite de WhatsApp. */
export async function renderSticker(
  options: RenderOptions,
  requestedFps = 15
): Promise<StickerRender> {
  const baseFps = Math.min(24, Math.max(8, Math.round(requestedFps)));

  const attempts = [
    { size: STICKER_SIZE, fps: baseFps, quality: 78 },
    { size: STICKER_SIZE, fps: Math.min(baseFps, 12), quality: 62 },
    { size: STICKER_SIZE, fps: Math.min(baseFps, 10), quality: 48 },
    { size: STICKER_SIZE, fps: 8, quality: 36 },
    { size: 480, fps: 8, quality: 30 },
    { size: 400, fps: 6, quality: 24 },
  ];

  let best: StickerRender | null = null;

  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    const filter = squareFilter(
      attempt.size,
      options.mode,
      options.focusX,
      options.focusY,
      attempt.fps,
      true
    );

    await runProcess(
      toolPath("ffmpeg"),
      [
        "-y",
        ...resourceArgs(),
        "-ss",
        num(options.start),
        "-i",
        options.input,
        "-t",
        num(options.duration),
        "-an",
        "-vf",
        filter,
        "-c:v",
        "libwebp",
        "-lossless",
        "0",
        "-q:v",
        String(attempt.quality),
        "-compression_level",
        "6",
        "-loop",
        "0",
        options.output,
      ],
      { timeoutMs: 5 * 60_000 }
    );

    const info = await stat(options.output);
    best = {
      file: options.output,
      bytes: info.size,
      width: attempt.size,
      height: attempt.size,
      fps: attempt.fps,
      attempts: index + 1,
    };

    if (info.size <= STICKER_TARGET_BYTES) break;
  }

  if (!best) {
    throw new Error("No se pudo generar el sticker.");
  }

  return best;
}

async function renderSquareVideo(
  options: RenderOptions,
  size: number
): Promise<{
  file: string;
  bytes: number;
  width: number;
  height: number;
}> {
  const filter = squareFilter(
    size,
    options.mode === "fit" ? "fit" : "cover",
    options.focusX,
    options.focusY,
    30,
    false
  );

  await runProcess(
    toolPath("ffmpeg"),
    [
      "-y",
      ...resourceArgs(),
      "-ss",
      num(options.start),
      "-i",
      options.input,
      "-t",
      num(options.duration),
      "-map",
      "0:v:0",
      "-map",
      "0:a:0?",
      "-vf",
      filter,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      options.output,
    ],
    { timeoutMs: 10 * 60_000 }
  );

  const info = await stat(options.output);
  return {
    file: options.output,
    bytes: info.size,
    width: size,
    height: size,
  };
}

export function renderClip(options: RenderOptions) {
  return renderSquareVideo(options, VIDEO_SIZE);
}

/** Fuente cuadrada y corta para crear un sticker con sonido dentro de WhatsApp. */
export function renderSoundSticker(options: RenderOptions) {
  return renderSquareVideo(options, SOUND_STICKER_SIZE);
}

/**
 * Audio nativo del sticker: Ogg/Opus mono a 48 kHz. WhatsApp sube este archivo
 * aparte del WebP y los une en el mensaje. Si el video no tiene audio, se
 * genera un silencio para que el sticker siga siendo válido.
 */
export async function renderSoundAudio(
  options: RenderOptions & { silent?: boolean }
): Promise<{ file: string; bytes: number }> {
  const args = ["-y", ...resourceArgs()];

  if (options.silent) {
    args.push(
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=48000:cl=mono",
      "-t",
      num(options.duration)
    );
  } else {
    args.push(
      "-ss",
      num(options.start),
      "-i",
      options.input,
      "-t",
      num(options.duration),
      "-map",
      "0:a:0"
    );
  }

  args.push(
    "-vn",
    "-ac",
    "1",
    "-ar",
    "48000",
    "-c:a",
    "libopus",
    "-b:a",
    "48k",
    "-application",
    "audio",
    "-map_metadata",
    "-1",
    options.output
  );

  await runProcess(toolPath("ffmpeg"), args, { timeoutMs: 5 * 60_000 });

  const info = await stat(options.output);
  return { file: options.output, bytes: info.size };
}

export async function renderGif(options: RenderOptions): Promise<{
  file: string;
  bytes: number;
  width: number;
  height: number;
}> {
  const baseFilter = squareFilter(
    GIF_SIZE,
    "cover",
    options.focusX,
    options.focusY,
    12,
    false
  );

  const filterComplex =
    `${baseFilter},split[a][b];` +
    `[a]palettegen=max_colors=160:stats_mode=diff[p];` +
    `[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle[out]`;

  await runProcess(
    toolPath("ffmpeg"),
    [
      "-y",
      ...resourceArgs(),
      "-ss",
      num(options.start),
      "-i",
      options.input,
      "-t",
      num(options.duration),
      "-filter_complex",
      filterComplex,
      "-map",
      "[out]",
      "-loop",
      "0",
      "-an",
      options.output,
    ],
    { timeoutMs: 10 * 60_000 }
  );

  const info = await stat(options.output);
  return {
    file: options.output,
    bytes: info.size,
    width: GIF_SIZE,
    height: GIF_SIZE,
  };
}
