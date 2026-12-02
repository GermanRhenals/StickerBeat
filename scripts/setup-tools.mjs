#!/usr/bin/env node
/**
 * Descarga yt-dlp y ffmpeg/ffprobe dentro de .tools/ si no están instalados.
 * Uso: npm run setup:tools [-- --force]
 */
import { createWriteStream } from "node:fs";
import { mkdir, rm, readdir, copyFile, stat, chmod } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import os from "node:os";
import process from "node:process";

const ROOT = path.resolve(import.meta.dirname, "..");
const TOOLS = path.join(ROOT, ".tools");
const TMP = path.join(TOOLS, ".tmp");
const FORCE = process.argv.includes("--force");
const IS_WIN = process.platform === "win32";

const YTDLP_URL = IS_WIN
  ? "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
  : "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp";

// Build "essentials" de gyan.dev: incluye ffmpeg y ffprobe con libwebp.
const FFMPEG_ZIP_URL =
  "https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip";

function log(msg) {
  console.log(`[tools] ${msg}`);
}

function inPath(name, versionArgs = ["-version"]) {
  const exts = IS_WIN ? [".exe", ".cmd", ".bat", ""] : [""];
  const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const ext of exts) {
      try {
        const full = path.join(dir, name + ext);
        if (spawnSync(full, versionArgs, { stdio: "ignore" }).status === 0) {
          return full;
        }
      } catch {
        // seguimos buscando
      }
    }
  }
  return null;
}

function versionOf(bin, args = ["-version"]) {
  const res = spawnSync(bin, args, { encoding: "utf8" });
  if (res.status !== 0) return null;
  return (res.stdout || res.stderr || "").split(/\r?\n/)[0] || null;
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function download(url, dest, label) {
  log(`Descargando ${label}...`);
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "user-agent": "stickerbeat-setup/1.0" },
  });
  if (!res.ok || !res.body) {
    throw new Error(`No se pudo descargar ${label}: HTTP ${res.status}`);
  }
  const total = Number(res.headers.get("content-length") || 0);
  let received = 0;
  let lastLog = 0;
  const body = Readable.fromWeb(res.body);
  body.on("data", (chunk) => {
    received += chunk.length;
    const now = Date.now();
    if (now - lastLog > 2500) {
      lastLog = now;
      const mb = (received / 1024 / 1024).toFixed(1);
      const pct = total ? ` (${Math.round((received / total) * 100)}%)` : "";
      log(`  ${mb} MB${pct}`);
    }
  });
  await pipeline(body, createWriteStream(dest));
  log(`  ${label} listo (${(received / 1024 / 1024).toFixed(1)} MB).`);
}

async function extractZip(zip, dest) {
  await mkdir(dest, { recursive: true });
  const cmd = IS_WIN ? "powershell.exe" : "unzip";
  const args = IS_WIN
    ? [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`,
      ]
    : ["-q", zip, "-d", dest];
  const res = spawnSync(cmd, args, { stdio: "inherit" });
  if (res.status !== 0) throw new Error("Falló la extracción del ZIP de ffmpeg.");
}

async function findFile(dir, name) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = await findFile(full, name);
      if (found) return found;
    } else if (entry.name.toLowerCase() === name.toLowerCase()) {
      return full;
    }
  }
  return null;
}

async function setupYtDlp() {
  const bin = path.join(TOOLS, IS_WIN ? "yt-dlp.exe" : "yt-dlp");
  if (!FORCE && (await exists(bin))) {
    log(`yt-dlp ya está en .tools (${versionOf(bin, ["--version"]) || "versión desconocida"}).`);
    return;
  }
  if (!FORCE) {
    const existing = inPath("yt-dlp", ["--version"]);
    if (existing) {
      log(`yt-dlp ya está en PATH: ${existing}`);
      return;
    }
  }
  await download(YTDLP_URL, bin, "yt-dlp");
  if (!IS_WIN) await chmod(bin, 0o755);
  const version = versionOf(bin, ["--version"]);
  if (!version) throw new Error("yt-dlp se descargó pero no se pudo ejecutar.");
  log(`yt-dlp OK: ${version}`);
}

async function setupFfmpeg() {
  const ffmpegDest = path.join(TOOLS, IS_WIN ? "ffmpeg.exe" : "ffmpeg");
  const ffprobeDest = path.join(TOOLS, IS_WIN ? "ffprobe.exe" : "ffprobe");

  const ffmpegOk = !FORCE && (await exists(ffmpegDest)) && versionOf(ffmpegDest);
  const ffprobeOk = !FORCE && (await exists(ffprobeDest)) && versionOf(ffprobeDest);

  if (ffmpegOk && ffprobeOk) {
    log(`ffmpeg ya está en .tools (${ffmpegOk}).`);
    return;
  }

  if (!FORCE) {
    const ffmpegPath = inPath("ffmpeg");
    const ffprobePath = inPath("ffprobe");
    if (ffmpegPath && ffprobePath) {
      log(`ffmpeg ya está en PATH: ${ffmpegPath}`);
      return;
    }
  }

  if (!IS_WIN) {
    throw new Error(
      "En macOS/Linux instala ffmpeg con tu gestor de paquetes (brew install ffmpeg / apt install ffmpeg) y vuelve a ejecutar el setup."
    );
  }

  const zip = path.join(TMP, "ffmpeg.zip");
  const extractDir = path.join(TMP, "ffmpeg");
  await rm(extractDir, { recursive: true, force: true });
  await download(FFMPEG_ZIP_URL, zip, "ffmpeg (build essentials)");
  log("Extrayendo ffmpeg...");
  await extractZip(zip, extractDir);

  const ffmpeg = await findFile(extractDir, "ffmpeg.exe");
  const ffprobe = await findFile(extractDir, "ffprobe.exe");
  if (!ffmpeg || !ffprobe) throw new Error("No se encontraron ffmpeg/ffprobe en el ZIP.");

  await copyFile(ffmpeg, ffmpegDest);
  await copyFile(ffprobe, ffprobeDest);
  await rm(zip, { force: true });
  await rm(extractDir, { recursive: true, force: true });

  const version = versionOf(ffmpegDest);
  if (!version) throw new Error("ffmpeg se copió pero no se pudo ejecutar.");
  log(`ffmpeg OK: ${version}`);
}

async function main() {
  await mkdir(TOOLS, { recursive: true });
  await mkdir(TMP, { recursive: true });
  log(`Carpeta de herramientas: ${TOOLS}`);
  log(`Sistema: ${os.platform()} ${os.arch()}`);

  await setupYtDlp();
  await setupFfmpeg();

  log("Todo listo. Ya puedes ejecutar: npm run dev");
}

main().catch((err) => {
  console.error(`[tools] ERROR: ${err.message}`);
  process.exit(1);
});
