import type { ApiError } from "@/lib/shared/types";
import { ProcessError } from "./tools";

const STATUS_BY_CODE: Record<string, number> = {
  TOOL_NOT_FOUND: 503,
  TIMEOUT: 504,
  HOST_NOT_ALLOWED: 400,
  INVALID_URL: 400,
  EMPTY_URL: 400,
  INVALID_PROTOCOL: 400,
  TOO_LONG: 400,
  TOO_LARGE: 413,
  NOT_VIDEO: 415,
  EMPTY_FILE: 400,
  NO_VIDEO: 422,
  NO_DURATION: 422,
  LIVE: 422,
  UPCOMING: 422,
  PRIVATE: 422,
  UNAVAILABLE: 422,
  BOT_CHECK: 422,
  LOGIN_REQUIRED: 422,
  UNSUPPORTED_URL: 422,
  FORMAT_UNAVAILABLE: 422,
  NETWORK: 502,
  SELECTION_TOO_SHORT: 400,
  SELECTION_TOO_LONG: 400,
};

const HINTS: Record<string, string> = {
  TOOL_NOT_FOUND:
    "Ejecuta `npm run setup:tools` en la carpeta del proyecto para instalar ffmpeg y yt-dlp.",
  BOT_CHECK:
    "YouTube/TikTok a veces bloquean descargas automáticas. Sube un archivo de cookies (`.data/cookies.txt`) o usa la opción de subir el video desde tu dispositivo.",
  LOGIN_REQUIRED:
    "Puedes exportar las cookies de tu navegador con una extensión (formato Netscape) y guardarlas en `.data/cookies.txt`.",
  TOO_LONG: "Recorta el video antes de subirlo o usa un enlace a un fragmento más corto.",
  UNAVAILABLE: "Comprueba que el video sea público y que el enlace funcione en tu navegador.",
};

export function apiError(error: unknown, fallback: string): Response {
  const isProcess = error instanceof ProcessError;
  const code = isProcess ? error.code : "INTERNAL";
  const message =
    error instanceof Error && error.message ? error.message : fallback;
  const status = STATUS_BY_CODE[code] ?? 500;

  if (status >= 500) {
    console.error("[stickerbeat]", code, error);
  }

  const payload: ApiError = {
    error: status >= 500 && !isProcess ? fallback : message,
    code,
    hint: HINTS[code],
  };

  return Response.json(payload, { status });
}
