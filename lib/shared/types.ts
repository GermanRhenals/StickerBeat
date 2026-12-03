export type AssetKind = "url" | "upload";

export type Asset = {
  id: string;
  kind: AssetKind;
  title: string;
  author?: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  sourceUrl?: string;
  createdAt: number;
};

export type PublicAsset = Asset & {
  /** URL interna para reproducir el video. */
  src: string;
  /** URL interna del poster (si existe). */
  poster?: string;
};

export type ToolInfo = {
  ok: boolean;
  version?: string;
  error?: string;
};

export type Health = {
  ok: boolean;
  tools: {
    ffmpeg: ToolInfo;
    ffprobe: ToolInfo;
    ytdlp: ToolInfo;
  };
  limits: {
    maxSourceDuration: number;
    maxStickerDuration: number;
    maxUploadBytes: number;
    stickerTargetBytes: number;
  };
};

export type CropMode = "cover" | "fit";

export type ExportRequest = {
  assetId: string;
  start: number;
  end: number;
  focusX: number;
  focusY: number;
  mode: CropMode;
  fps?: number;
};

export type ExportFile = {
  label: string;
  url: string;
  bytes: number;
  mime: string;
  ext: string;
  width: number;
  height: number;
  duration: number;
};

/** Par nativo que usa la extensión para enviar un sticker con sonido desde WhatsApp Web. */
export type NativeSoundSticker = {
  /** WebP animado 512×512 con EXIF `sound-sha256`. */
  webp: ExportFile;
  /** Audio Ogg/Opus mono 48 kHz que WhatsApp sube por separado. */
  audio: ExportFile;
  /** Duración del audio en segundos (entero para WhatsApp). */
  seconds: number;
  /** Lado del WebP en píxeles. */
  side: number;
};

export type ExportResult = {
  jobId: string;
  duration: number;
  /** Fuente MP4 de hasta 5 s para el creador de stickers con sonido de WhatsApp. */
  soundSticker?: ExportFile;
  /** WebP + Ogg/Opus listos para enviar como sticker nativo desde WhatsApp Web. */
  soundStickerNative?: NativeSoundSticker;
  sticker: ExportFile;
  video: ExportFile;
  gif?: ExportFile;
  warnings: string[];
};

export type ApiError = {
  error: string;
  code?: string;
  hint?: string;
};

export type ResolveJobStatus =
  | { state: "processing" }
  | { state: "completed"; asset: PublicAsset }
  | { state: "failed"; error: ApiError };

export type ExportJobStatus =
  | { state: "processing" }
  | { state: "completed"; result: ExportResult }
  | { state: "failed"; error: ApiError };
