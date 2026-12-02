/** Límites y constantes compartidas entre cliente y servidor. */

export const MAX_SOURCE_DURATION = 30 * 60; // 30 min
export const MAX_STICKER_DURATION = 10; // límite de WhatsApp para stickers animados
// WhatsApp limita a 5 s el audio original de un sticker creado desde video.
export const MAX_SOUND_STICKER_DURATION = 5;
export const MIN_SELECTION = 0.4;
export const MAX_UPLOAD_BYTES = 150 * 1024 * 1024; // 150 MB
export const STICKER_SIZE = 512;
export const STICKER_TARGET_BYTES = 480 * 1024; // margen bajo el límite de 500 KB
export const SOUND_STICKER_SIZE = 512;
export const VIDEO_SIZE = 720;
export const GIF_SIZE = 480;
export const MAX_DOWNLOAD_HEIGHT = 1280;
export const DATA_TTL_MS = 3 * 60 * 60 * 1000; // 3 h

export const ALLOWED_HOSTS = [
  "youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "tiktok.com",
  "instagram.com",
  "facebook.com",
  "fb.watch",
  "twitter.com",
  "x.com",
  "vimeo.com",
  "dailymotion.com",
  "dai.ly",
  "reddit.com",
  "redd.it",
  "twitch.tv",
  "streamable.com",
];

export const PLATFORMS = [
  { id: "youtube", label: "YouTube", hint: "youtube.com · youtu.be" },
  { id: "tiktok", label: "TikTok", hint: "tiktok.com" },
  { id: "instagram", label: "Instagram", hint: "Reels y publicaciones" },
  { id: "facebook", label: "Facebook", hint: "facebook.com · fb.watch" },
  { id: "x", label: "X / Twitter", hint: "x.com" },
  { id: "vimeo", label: "Vimeo", hint: "vimeo.com" },
] as const;

export const STICKER_MIME = "image/webp";
export const VIDEO_MIME = "video/mp4";
export const AUDIO_MIME = "audio/ogg";
export const GIF_MIME = "image/gif";

/** Metadatos que se incrustan en el WebP del sticker con sonido. */
export const SOUND_STICKER_PACK_NAME = "StickerBeat";
export const SOUND_STICKER_PACK_PUBLISHER = "German Rhenals";
