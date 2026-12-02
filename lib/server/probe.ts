import { readFile } from "node:fs/promises";
import { runProcess, toolPath, ProcessError } from "./tools";

export type ProbeResult = {
  duration: number;
  width: number;
  height: number;
  videoCodec?: string;
  audioCodec?: string;
  hasAudio: boolean;
  size: number;
  rotation: number;
};

type FfprobeJson = {
  format?: { duration?: string; size?: string };
  streams?: Array<{
    codec_type?: string;
    codec_name?: string;
    width?: number;
    height?: number;
    duration?: string;
    tags?: { rotate?: string };
    side_data_list?: Array<{ rotation?: number }>;
  }>;
};

export async function probeMedia(file: string): Promise<ProbeResult> {
  const { stdout } = await runProcess(
    toolPath("ffprobe"),
    [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      file,
    ],
    { timeoutMs: 60_000 }
  );

  const data = JSON.parse(stdout) as FfprobeJson;
  const streams = data.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");

  if (!video || !video.width || !video.height) {
    throw new ProcessError(
      "El archivo no contiene una pista de video válida.",
      "NO_VIDEO"
    );
  }

  let rotation = 0;
  const sideRotation = video.side_data_list?.find((s) => s.rotation != null)?.rotation;
  if (typeof sideRotation === "number") rotation = Math.abs(sideRotation) % 360;
  else if (video.tags?.rotate) rotation = Math.abs(Number(video.tags.rotate)) % 360;

  // Si el video viene rotado 90/270, las dimensiones visibles están intercambiadas.
  const swap = rotation === 90 || rotation === 270;

  const duration = Number(data.format?.duration ?? video.duration ?? 0);
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new ProcessError(
      "No se pudo determinar la duración del video.",
      "NO_DURATION"
    );
  }

  return {
    duration,
    width: swap ? video.height : video.width,
    height: swap ? video.width : video.height,
    videoCodec: video.codec_name,
    audioCodec: audio?.codec_name,
    hasAudio: Boolean(audio),
    size: Number(data.format?.size ?? 0),
    rotation,
  };
}

export async function readJsonFile<T>(file: string): Promise<T> {
  const raw = await readFile(file, "utf8");
  return JSON.parse(raw) as T;
}
