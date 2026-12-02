import { createHash, randomUUID } from "node:crypto";

/**
 * WhatsApp guarda la información del sticker en un bloque EXIF con una etiqueta
 * TIFF propia (0x5741, "WA") que contiene JSON. Para un sticker con sonido, ese
 * JSON incluye `sound-sha256`, el SHA-256 en base64 del audio Ogg/Opus. Sin ese
 * vínculo, WhatsApp no reconoce el WebP como sticker con audio.
 */

export type StickerMetadata = {
  "sticker-pack-id": string;
  "sticker-pack-name"?: string;
  "sticker-pack-publisher"?: string;
  emojis: string[];
  "sound-sha256"?: string;
};

type Chunk = { fourcc: string; data: Buffer };

export function sha256Base64(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("base64");
}

export function buildStickerExif(metadata: StickerMetadata): Buffer {
  const json = Buffer.from(JSON.stringify(metadata), "utf8");
  const out = Buffer.alloc(26 + json.length);
  out.write("MM", 0, "ascii");
  out.writeUInt16BE(0x002a, 2);
  out.writeUInt32BE(8, 4); // offset al IFD
  out.writeUInt16BE(1, 8); // una entrada
  out.writeUInt16BE(0x5741, 10); // etiqueta "WA"
  out.writeUInt16BE(7, 12); // tipo UNDEFINED
  out.writeUInt32BE(json.length, 14);
  out.writeUInt32BE(26, 18); // offset del JSON
  out.writeUInt32BE(0, 22); // siguiente IFD
  json.copy(out, 26);
  return out;
}

export function buildSoundStickerMetadata(options: {
  soundSha256: string;
  packName?: string;
  publisher?: string;
}): StickerMetadata {
  return {
    "sticker-pack-id": randomUUID(),
    ...(options.packName ? { "sticker-pack-name": options.packName } : {}),
    ...(options.publisher
      ? { "sticker-pack-publisher": options.publisher }
      : {}),
    emojis: ["🔊"],
    "sound-sha256": options.soundSha256,
  };
}

function readChunks(webp: Buffer): Chunk[] {
  if (
    webp.length < 12 ||
    webp.toString("ascii", 0, 4) !== "RIFF" ||
    webp.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error("El archivo no es un WebP válido.");
  }

  const chunks: Chunk[] = [];
  let offset = 12;
  while (offset + 8 <= webp.length) {
    const fourcc = webp.toString("ascii", offset, offset + 4);
    const size = webp.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > webp.length) break;
    chunks.push({ fourcc, data: webp.subarray(start, end) });
    offset = end + (size & 1);
  }
  return chunks;
}

function riffChunk(fourcc: string, data: Buffer): Buffer {
  const pad = data.length & 1;
  const out = Buffer.alloc(8 + data.length + pad);
  out.write(fourcc, 0, "ascii");
  out.writeUInt32LE(data.length, 4);
  data.copy(out, 8);
  return out;
}

function riffFile(chunks: Chunk[]): Buffer {
  const body = Buffer.concat(chunks.map((chunk) => riffChunk(chunk.fourcc, chunk.data)));
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + body.length, 4);
  header.write("WEBP", 8, "ascii");
  return Buffer.concat([header, body]);
}

function vp8xData(options: {
  side: number;
  animated: boolean;
  alpha: boolean;
}): Buffer {
  const data = Buffer.alloc(10);
  data[0] =
    (options.animated ? 0x02 : 0) | (options.alpha ? 0x10 : 0) | 0x08;
  const dimension = Math.max(0, options.side - 1);
  data[4] = dimension & 0xff;
  data[5] = (dimension >> 8) & 0xff;
  data[6] = (dimension >> 16) & 0xff;
  data[7] = dimension & 0xff;
  data[8] = (dimension >> 8) & 0xff;
  data[9] = (dimension >> 16) & 0xff;
  return data;
}

/** Inserta (o reemplaza) el bloque EXIF de un WebP sin volver a codificar la imagen. */
export function injectWebpExif(
  webp: Buffer,
  exif: Buffer,
  options: { side: number; animated?: boolean }
): Buffer {
  const chunks = readChunks(webp).filter((chunk) => chunk.fourcc !== "EXIF");
  const hasAlpha = chunks.some(
    (chunk) => chunk.fourcc === "ALPH" || chunk.fourcc === "VP8L"
  );

  const vp8x = chunks.find((chunk) => chunk.fourcc === "VP8X");
  if (vp8x) {
    const data = Buffer.from(vp8x.data);
    data[0] = (data[0] ?? 0) | 0x08;
    if (options.animated) data[0] |= 0x02;
    if (hasAlpha) data[0] |= 0x10;
    vp8x.data = data;
  } else {
    chunks.unshift({
      fourcc: "VP8X",
      data: vp8xData({
        side: options.side,
        animated: options.animated ?? true,
        alpha: hasAlpha,
      }),
    });
  }

  chunks.push({ fourcc: "EXIF", data: exif });
  return riffFile(chunks);
}
