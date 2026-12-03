#!/usr/bin/env node
/**
 * Prueba end-to-end contra un servidor ya arrancado.
 *
 *   npm run smoke
 *   npm run smoke -- --video .data/test-source.mp4 --base http://localhost:3000
 *
 * Comprueba: health, subida, exportación (fuente con sonido + WebP + clip
 * MP4 + GIF), descarga de los archivos, par nativo WebP + Ogg/Opus con EXIF
 * `sound-sha256` y soporte de HTTP Range en /api/media.
 */
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
function arg(name, fallback) {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const BASE = arg("base", process.env.SMOKE_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const VIDEO = path.resolve(arg("video", path.join(process.cwd(), ".data", "test-source.mp4")));

let failures = 0;
function ok(label, extra = "") {
  console.log(`  ✓ ${label}${extra ? ` — ${extra}` : ""}`);
}
function fail(label, detail) {
  failures += 1;
  console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
}
function assert(condition, label, detail) {
  if (condition) ok(label, detail);
  else fail(label, detail);
}

async function fetchWithTimeout(url, options = {}, ms = 30_000) {
  return fetch(url, { ...options, signal: AbortSignal.timeout(ms) });
}

function sha256Base64(bytes) {
  return createHash("sha256").update(bytes).digest("base64");
}

/** Devuelve los chunks RIFF de un WebP con su contenido. */
function webpChunks(buffer) {
  const chunks = [];
  if (buffer.toString("ascii", 0, 4) !== "RIFF") return chunks;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourcc = buffer.toString("ascii", offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > buffer.length) break;
    chunks.push({ fourcc, data: buffer.subarray(start, end) });
    offset = end + (size & 1);
  }
  return chunks;
}

/** Lee la etiqueta TIFF 0x5741 (JSON de WhatsApp) del bloque EXIF. */
function readWhatsAppMetadata(exif) {
  if (exif.length < 8) return null;
  const little = exif.toString("ascii", 0, 2) === "II";
  const u16 = (offset) => (little ? exif.readUInt16LE(offset) : exif.readUInt16BE(offset));
  const u32 = (offset) => (little ? exif.readUInt32LE(offset) : exif.readUInt32BE(offset));
  if (u16(2) !== 0x002a) return null;

  const ifd = u32(4);
  if (ifd + 2 > exif.length) return null;
  const entries = u16(ifd);
  for (let i = 0; i < entries; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > exif.length) return null;
    if (u16(entry) !== 0x5741) continue;
    const count = u32(entry + 4);
    const valueOffset = u32(entry + 8);
    const end = valueOffset + count;
    if (end > exif.length) return null;
    try {
      return JSON.parse(exif.toString("utf8", valueOffset, end));
    } catch {
      return null;
    }
  }
  return null;
}

async function main() {
  console.log(`\nSmoke test contra ${BASE}\n`);

  let info;
  try {
    info = await stat(VIDEO);
  } catch {
    console.error(`No existe el video de prueba: ${VIDEO}`);
    console.error("Crea uno con ffmpeg (ver README) o pasa --video <ruta>.");
    process.exit(1);
  }
  console.log(`Video de prueba: ${VIDEO} (${(info.size / 1024 / 1024).toFixed(1)} MB)\n`);

  // 1. Health
  console.log("1. Estado del servidor");
  const healthResponse = await fetchWithTimeout(`${BASE}/api/health`);
  assert(healthResponse.ok, "GET /api/health responde 200", String(healthResponse.status));
  const health = await healthResponse.json();
  assert(health.ok === true, "ffmpeg y ffprobe disponibles");
  assert(health.tools?.ytdlp?.ok === true, "yt-dlp disponible", health.tools?.ytdlp?.version ?? "");
  if (!health.ok) throw new Error("El servidor no tiene las herramientas necesarias.");

  // 2. Subida
  console.log("\n2. Subida del video");
  const buffer = await readFile(VIDEO);
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: "video/mp4" }), path.basename(VIDEO));
  const uploadResponse = await fetchWithTimeout(`${BASE}/api/upload`, {
    method: "POST",
    body: form,
  }, 300_000);
  const uploadBody = await uploadResponse.json();
  assert(uploadResponse.ok, "POST /api/upload responde 200", String(uploadResponse.status));
  if (!uploadResponse.ok) throw new Error(uploadBody?.error || "La subida falló.");

  const asset = uploadBody.asset;
  assert(typeof asset?.id === "string", "El asset tiene id", asset?.id);
  assert(asset?.hasAudio === true, "El asset detecta audio");
  assert(asset?.poster, "Se generó la miniatura", asset?.poster);

  // 3. Range en /api/media
  console.log("\n3. Streaming del video");
  const rangeResponse = await fetchWithTimeout(`${BASE}/api/media/${asset.id}`, {
    headers: { Range: "bytes=0-499" },
  });
  assert(rangeResponse.status === 206, "GET /api/media acepta Range", String(rangeResponse.status));
  assert(
    rangeResponse.headers.get("content-range")?.startsWith("bytes 0-499/"),
    "Content-Range correcto",
    rangeResponse.headers.get("content-range") ?? ""
  );

  const thumbResponse = await fetchWithTimeout(`${BASE}/api/thumb/${asset.id}`);
  assert(thumbResponse.ok, "GET /api/thumb responde 200", String(thumbResponse.status));

  // 4. Exportación
  console.log("\n4. Exportación (3 s)");
  const exportResponse = await fetchWithTimeout(`${BASE}/api/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      assetId: asset.id,
      start: 0.5,
      end: 3.5,
      focusX: 0.5,
      focusY: 0.5,
      mode: "cover",
      fps: 15,
    }),
  }, 30_000);
  const exportBody = await exportResponse.json();
  assert(
    exportResponse.status === 202,
    "POST /api/export responde 202",
    String(exportResponse.status)
  );
  if (exportResponse.status !== 202 || !exportBody?.jobId) {
    throw new Error(exportBody?.error || "La exportación no se pudo iniciar.");
  }

  let result;
  const exportDeadline = Date.now() + 45 * 60_000;
  for (;;) {
    if (Date.now() > exportDeadline) {
      throw new Error("La exportación tardó demasiado.");
    }
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    const pollResponse = await fetchWithTimeout(
      `${BASE}/api/export/${exportBody.jobId}`
    );
    const pollBody = await pollResponse.json();
    if (!pollResponse.ok) {
      throw new Error(pollBody?.error || "No se pudo consultar la exportación.");
    }
    if (pollBody.state === "completed") {
      result = pollBody.result;
      break;
    }
    if (pollBody.state === "failed") {
      throw new Error(pollBody.error?.error || "La exportación falló.");
    }
  }
  assert(Boolean(result?.jobId), "GET /api/export/[jobId] completa el trabajo");
  assert(
    result?.soundSticker?.width === 512,
    "Fuente con sonido 512×512",
    `${result?.soundSticker?.width}×${result?.soundSticker?.height}`
  );
  assert(
    result?.soundSticker?.duration <= 5,
    "Fuente con sonido ≤ 5 s",
    `${result?.soundSticker?.duration} s`
  );
  assert(result?.sticker?.width === 512, "Sticker 512×512", `${result?.sticker?.width}×${result?.sticker?.height}`);
  assert(
    result?.sticker?.bytes > 0 && result.sticker.bytes <= 500 * 1024,
    "Sticker ≤ 500 KB",
    `${Math.round((result?.sticker?.bytes ?? 0) / 1024)} KB`
  );
  assert(result?.video?.width === 720, "Clip 720×720", `${result?.video?.width}×${result?.video?.height}`);
  assert(Boolean(result?.gif), "GIF generado", result?.gif ? `${Math.round(result.gif.bytes / 1024)} KB` : "");

  // 5. Descarga de los archivos
  console.log("\n5. Archivos finales");
  const downloaded = new Map();
  for (const [name, file] of Object.entries({
    soundSticker: result.soundSticker,
    soundStickerWebp: result.soundStickerNative?.webp,
    soundStickerAudio: result.soundStickerNative?.audio,
    sticker: result.sticker,
    clip: result.video,
    gif: result.gif,
  })) {
    if (!file) continue;
    const response = await fetchWithTimeout(`${BASE}${file.url}`, {}, 120_000);
    const bytes = Buffer.from(await response.arrayBuffer());
    downloaded.set(name, bytes);
    const typeOk = (response.headers.get("content-type") || "").startsWith(file.mime);
    assert(
      response.ok && bytes.length === file.bytes && typeOk,
      `${name} descargable`,
      `${bytes.length} bytes · ${response.headers.get("content-type")}`
    );
  }

  const webp = await fetchWithTimeout(`${BASE}${result.sticker.url}`);
  const webpHead = Buffer.from(await webp.arrayBuffer()).subarray(0, 12);
  assert(
    webpHead.toString("ascii", 0, 4) === "RIFF" && webpHead.toString("ascii", 8, 12) === "WEBP",
    "El sticker tiene cabecera WebP"
  );

  // 5b. Par nativo para WhatsApp Web
  console.log("\n5b. Sticker nativo (WebP + Ogg/Opus)");
  const native = result?.soundStickerNative;
  assert(Boolean(native?.webp && native?.audio), "La exportación incluye el par nativo");
  assert(native?.side === 512, "WebP nativo 512×512", `${native?.side}×${native?.side}`);
  assert(
    native?.seconds >= 1 && native?.seconds <= 5,
    "Audio nativo entero entre 1 y 5 s",
    `${native?.seconds} s`
  );

  const nativeWebp = downloaded.get("soundStickerWebp");
  const nativeAudio = downloaded.get("soundStickerAudio");

  if (nativeWebp && nativeAudio) {
    assert(
      nativeAudio.toString("ascii", 0, 4) === "OggS",
      "El audio nativo es Ogg"
    );
    const opusHead = nativeAudio.indexOf(Buffer.from("OpusHead", "ascii"));
    assert(opusHead > 0, "El audio contiene la cabecera OpusHead", `offset ${opusHead}`);

    const chunks = webpChunks(nativeWebp);
    const animated = chunks.some((chunk) => chunk.fourcc === "ANMF");
    assert(animated, "El WebP nativo es animado");
    assert(
      webpChunks(nativeWebp).some((chunk) => chunk.fourcc === "EXIF"),
      "El WebP nativo incluye EXIF"
    );

    const exif = chunks.find((chunk) => chunk.fourcc === "EXIF")?.data;
    const metadata = exif ? readWhatsAppMetadata(exif) : null;
    assert(Boolean(metadata), "El EXIF contiene la etiqueta 0x5741");
    const expected = sha256Base64(nativeAudio);
    assert(
      metadata?.["sound-sha256"] === expected,
      "sound-sha256 coincide con el audio",
      metadata?.["sound-sha256"] ? `${metadata["sound-sha256"].slice(0, 12)}…` : ""
    );
    assert(
      Array.isArray(metadata?.emojis) && typeof metadata?.["sticker-pack-id"] === "string",
      "El EXIF trae emojis y sticker-pack-id"
    );
  }

  console.log(
    failures === 0
      ? "\nTodo correcto. La app genera el sticker nativo (WebP + Ogg/Opus), la fuente móvil, el WebP, el clip con audio y el GIF.\n"
      : `\n${failures} comprobación(es) fallaron.\n`
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(`\nSmoke test interrumpido: ${error.message}\n`);
  process.exit(1);
});
