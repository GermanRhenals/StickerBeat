#!/usr/bin/env node
/**
 * Algunos equipos con Windows Smart App Control bloquean el binario nativo
 * de SWC de Next.js. En ese caso copiamos el fallback WASM oficial dentro de
 * la carpeta que Next espera (node_modules/next/wasm) para que pueda usarlo.
 *
 * Se ejecuta antes de `dev` y `build`; si el binario nativo funciona, no hace nada.
 */
import { createRequire } from "node:module";
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);

const TRIPLES = {
  "win32-x64": ["win32-x64-msvc"],
  "win32-arm64": ["win32-arm64-msvc"],
  "darwin-x64": ["darwin-x64"],
  "darwin-arm64": ["darwin-arm64"],
  "linux-x64": ["linux-x64-gnu", "linux-x64-musl"],
  "linux-arm64": ["linux-arm64-gnu", "linux-arm64-musl"],
};

function nativeBindingsWork() {
  const candidates = TRIPLES[`${process.platform}-${process.arch}`] ?? [];
  for (const triple of candidates) {
    try {
      require(`@next/swc-${triple}`);
      return true;
    } catch {
      // probamos el siguiente
    }
  }
  return false;
}

async function main() {
  if (nativeBindingsWork()) return;

  let wasmDir;
  try {
    wasmDir = path.dirname(require.resolve("@next/swc-wasm-nodejs/package.json"));
  } catch {
    console.warn(
      "[next-wasm] El binario nativo de SWC no funciona y falta @next/swc-wasm-nodejs. Ejecuta npm install."
    );
    return;
  }

  const nextDir = path.dirname(require.resolve("next/package.json"));
  const target = path.join(nextDir, "wasm", "@next", "swc-wasm-nodejs");

  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await cp(wasmDir, target, { recursive: true, force: true });

  console.log(
    "[next-wasm] Binario nativo de SWC no disponible: usando el fallback WASM oficial de Next.js."
  );
}

main().catch((error) => {
  console.warn(`[next-wasm] ${error.message}`);
});
