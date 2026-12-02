#!/usr/bin/env node
/**
 * Prueba end-to-end contra un servidor ya arrancado.
 *
 *   npm run smoke
 *   npm run smoke -- --video .data/test-source.mp4 --base http://localhost:3000
 *
 * Comprueba: health, subida, exportación (fuente con sonido + WebP + clip
 * MP4 + GIF), descarga de los archivos y soporte de HTTP Range en /api/media.
 */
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
  }, 600_000);
  const exportBody = await exportResponse.json();
  assert(exportResponse.ok, "POST /api/export responde 200", String(exportResponse.status));
  if (!exportResponse.ok) throw new Error(exportBody?.error || "La exportación falló.");

  const result = exportBody.result;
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
  for (const [name, file] of Object.entries({
    soundSticker: result.soundSticker,
    sticker: result.sticker,
    clip: result.video,
    gif: result.gif,
  })) {
    if (!file) continue;
    const response = await fetchWithTimeout(`${BASE}${file.url}`, {}, 120_000);
    const bytes = Buffer.from(await response.arrayBuffer());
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

  console.log(
    failures === 0
      ? "\nTodo correcto. La app genera fuente con sonido, sticker, clip con audio y GIF.\n"
      : `\n${failures} comprobación(es) fallaron.\n`
  );
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(`\nSmoke test interrumpido: ${error.message}\n`);
  process.exit(1);
});
