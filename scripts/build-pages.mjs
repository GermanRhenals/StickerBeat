#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

if (apiUrl) {
  let parsed;
  try {
    parsed = new URL(apiUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_API_URL debe ser un origen HTTPS válido.");
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error(
      "NEXT_PUBLIC_API_URL debe ser solo el origen HTTPS del backend, sin rutas ni credenciales."
    );
  }
}

const result = spawnSync(
  process.execPath,
  [nextBin, "build", "pages-site", "--webpack"],
  {
    cwd: root,
    env: {
      ...process.env,
      NEXT_PUBLIC_STATIC_EXPORT: "true",
      PAGES_BASE_PATH: process.env.PAGES_BASE_PATH || "/StickerBeat",
    },
    stdio: "inherit",
  }
);

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
