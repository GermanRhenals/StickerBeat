#!/usr/bin/env node
/**
 * Genera los iconos PNG de la extensión sin dependencias externas.
 * Uso: node extension/scripts/generate-icons.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "..", "icons");
const SIZES = [16, 32, 48, 128];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function insideRoundedRect(x, y, size, radius) {
  const left = radius;
  const right = size - 1 - radius;
  const top = radius;
  const bottom = size - 1 - radius;
  if (x >= left && x <= right) return y >= 0 && y < size;
  if (y >= top && y <= bottom) return x >= 0 && x < size;
  const cx = x < left ? left : right;
  const cy = y < top ? top : bottom;
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

function mix(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function render(size) {
  const radius = Math.max(2, Math.round(size * 0.22));
  const center = (size - 1) / 2;
  const disc = size * 0.32;
  const barWidth = Math.max(1, Math.round(size * 0.07));
  const gap = Math.max(1, Math.round(size * 0.045));
  const heights = [0.34, 0.5, 0.4];
  const raw = Buffer.alloc((size * 4 + 1) * size);

  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const offset = row + 1 + x * 4;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      if (insideRoundedRect(x, y, size, radius)) {
        const t = (x + y) / (2 * (size - 1 || 1));
        // #c6ff4a -> #8b6cff
        r = mix(0xc6, 0x8b, t);
        g = mix(0xff, 0x6c, t);
        b = mix(0x4a, 0xff, t);
        a = 255;

        const dx = x - center;
        const dy = y - center;
        if (dx * dx + dy * dy <= disc * disc) {
          // Círculo oscuro central.
          r = 0x0b;
          g = 0x0f;
          b = 0x08;
          a = 235;

          const bars = heights.length;
          const total = bars * barWidth + (bars - 1) * gap;
          const start = Math.round(center - total / 2);
          for (let i = 0; i < bars; i += 1) {
            const bx = start + i * (barWidth + gap);
            const bh = Math.max(1, Math.round(size * heights[i] * 0.6));
            const top = Math.round(center - bh / 2);
            if (x >= bx && x < bx + barWidth && y >= top && y < top + bh) {
              r = 0xc6;
              g = 0xff;
              b = 0x4a;
              a = 255;
            }
          }
        }
      }

      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

await mkdir(OUT, { recursive: true });
for (const size of SIZES) {
  const file = path.join(OUT, `icon-${size}.png`);
  await writeFile(file, render(size));
  console.log(`icon-${size}.png`);
}
