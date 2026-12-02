import path from "node:path";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { ALLOWED_HOSTS, MAX_DOWNLOAD_HEIGHT } from "@/lib/shared/constants";
import { runProcess, toolPath, ProcessError } from "./tools";
import { DATA_DIR } from "./paths";

const EXE = process.platform === "win32" ? ".exe" : "";
const YTDLP = () => toolPath("yt-dlp");

export type VideoInfo = {
  id?: string;
  title?: string;
  description?: string;
  duration?: number;
  is_live?: boolean;
  live_status?: string;
  uploader?: string;
  channel?: string;
  thumbnail?: string;
  webpage_url?: string;
  ext?: string;
  width?: number;
  height?: number;
};

export function normalizeVideoUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new ProcessError("Pega un enlace de video para empezar.", "EMPTY_URL");
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new ProcessError("El enlace no es válido.", "INVALID_URL");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ProcessError("Solo se admiten enlaces http o https.", "INVALID_PROTOCOL");
  }

  if (url.username || url.password) {
    throw new ProcessError("El enlace no puede incluir credenciales.", "INVALID_URL");
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const allowed = ALLOWED_HOSTS.some(
    (root) => host === root || host.endsWith(`.${root}`)
  );

  if (!allowed) {
    throw new ProcessError(
      "Ese sitio no está en la lista de plataformas compatibles.",
      "HOST_NOT_ALLOWED",
      `Dominios permitidos: ${ALLOWED_HOSTS.slice(0, 8).join(", ")}…`
    );
  }

  return url;
}

function cookiesArgs(): string[] {
  const custom = process.env.YTDLP_COOKIES_FILE;
  const candidates = [
    custom,
    path.join(DATA_DIR, "cookies.txt"),
    path.join(process.cwd(), "cookies.txt"),
  ].filter(Boolean) as string[];

  for (const file of candidates) {
    if (existsSync(file)) return ["--cookies", file];
  }
  return [];
}

function commonArgs(): string[] {
  return [
    "--no-playlist",
    "--no-warnings",
    "--no-color",
    "--socket-timeout",
    "20",
    "--retries",
    "3",
    "--extractor-retries",
    "3",
    ...cookiesArgs(),
  ];
}

export function mapYtDlpError(error: unknown): ProcessError {
  if (error instanceof ProcessError) {
    const raw = `${error.message}\n${error.stderr}`.toLowerCase();

    if (error.code === "TOOL_NOT_FOUND") return error;
    if (error.code === "TIMEOUT") {
      return new ProcessError(
        "La descarga tardó demasiado. Prueba con un video más corto o súbelo directamente.",
        "TIMEOUT",
        error.stderr
      );
    }
    if (raw.includes("sign in to confirm") || raw.includes("not a bot")) {
      return new ProcessError(
        "La plataforma pidió verificación anti-bots. Añade cookies o sube el video directamente.",
        "BOT_CHECK",
        error.stderr
      );
    }
    if (raw.includes("private video") || raw.includes("this video is private")) {
      return new ProcessError("El video es privado.", "PRIVATE", error.stderr);
    }
    if (
      raw.includes("video unavailable") ||
      raw.includes("video is unavailable") ||
      raw.includes("has been removed")
    ) {
      return new ProcessError(
        "El video no está disponible (borrado o bloqueado por región).",
        "UNAVAILABLE",
        error.stderr
      );
    }
    if (raw.includes("login") || raw.includes("cookies")) {
      return new ProcessError(
        "La plataforma requiere iniciar sesión. Añade un archivo de cookies para continuar.",
        "LOGIN_REQUIRED",
        error.stderr
      );
    }
    if (raw.includes("unsupported url")) {
      return new ProcessError(
        "Ese enlace no es compatible. Prueba con un enlace directo al video.",
        "UNSUPPORTED_URL",
        error.stderr
      );
    }
    if (
      raw.includes("larger than max-file-size") ||
      raw.includes("max-filesize") ||
      raw.includes("file is larger")
    ) {
      return new ProcessError(
        "El video es demasiado grande para procesarlo. Prueba con uno más corto.",
        "TOO_LARGE",
        error.stderr
      );
    }
    if (raw.includes("requested format is not available")) {
      return new ProcessError(
        "No se encontró un formato compatible. Prueba otro enlace.",
        "FORMAT_UNAVAILABLE",
        error.stderr
      );
    }
    if (
      raw.includes("unable to download") ||
      raw.includes("connection") ||
      raw.includes("network") ||
      raw.includes("timed out")
    ) {
      return new ProcessError(
        "Hubo un problema de red al obtener el video. Inténtalo de nuevo.",
        "NETWORK",
        error.stderr
      );
    }
  }

  return error instanceof ProcessError
    ? error
    : new ProcessError("No se pudo procesar el video.", "UNKNOWN");
}

export async function getVideoInfo(url: URL): Promise<VideoInfo> {
  try {
    const { stdout } = await runProcess(
      YTDLP(),
      [
        ...commonArgs(),
        "--skip-download",
        "--dump-single-json",
        url.toString(),
      ],
      { timeoutMs: 90_000 }
    );

    const parsed = JSON.parse(stdout) as VideoInfo & { _type?: string };
    if (!parsed || typeof parsed !== "object") {
      throw new ProcessError("No se pudo leer la información del video.", "BAD_INFO");
    }
    return parsed;
  } catch (error) {
    throw mapYtDlpError(error);
  }
}

export async function downloadVideo(
  url: URL,
  targetDir: string
): Promise<string> {
  const template = path.join(targetDir, "source.%(ext)s");

  const format =
    `bv*[vcodec^=avc1][height<=${MAX_DOWNLOAD_HEIGHT}][width<=${MAX_DOWNLOAD_HEIGHT}]+ba[acodec^=mp4a]/` +
    `bv*[height<=${MAX_DOWNLOAD_HEIGHT}][width<=${MAX_DOWNLOAD_HEIGHT}]+ba/` +
    `b[height<=${MAX_DOWNLOAD_HEIGHT}][width<=${MAX_DOWNLOAD_HEIGHT}]/b`;

  try {
    const { stdout } = await runProcess(
      YTDLP(),
      [
        ...commonArgs(),
        "--newline",
        "--max-filesize",
        "250M",
        "-f",
        format,
        "--merge-output-format",
        "mp4",
        "--remux-video",
        "mp4",
        "-o",
        template,
        "--print",
        "after_move:filepath",
        url.toString(),
      ],
      { timeoutMs: 10 * 60_000 }
    );

    const lines = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const printed = lines.reverse().find((line) => existsSync(line));
    if (printed) return printed;

    const files = await readdir(targetDir);
    const video = files.find((file) => /\.(mp4|mkv|webm|mov|m4v)$/i.test(file));
    if (!video) {
      throw new ProcessError(
        "La descarga terminó pero no se encontró el archivo de video.",
        "NO_FILE"
      );
    }
    return path.join(targetDir, video);
  } catch (error) {
    throw mapYtDlpError(error);
  }
}
