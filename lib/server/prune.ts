import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { DATA_TTL_MS } from "@/lib/shared/constants";
import {
  ASSETS_DIR,
  JOBS_DIR,
  MEDIA_DIR,
  THUMB_DIR,
  TMP_DIR,
  isValidId,
} from "./paths";

let lastRun = 0;
let running = false;

async function olderThan(target: string, cutoff: number): Promise<boolean> {
  try {
    const info = await stat(target);
    return info.mtimeMs < cutoff;
  } catch {
    return false;
  }
}

async function pruneDir(dir: string, cutoff: number, remove: (name: string) => Promise<void>) {
  let entries: string[] = [];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry);
    if (await olderThan(full, cutoff)) {
      await remove(full).catch(() => {});
    }
  }
}

async function pruneJobs(cutoff: number) {
  let entries: string[] = [];
  try {
    entries = await readdir(JOBS_DIR);
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(JOBS_DIR, entry);
    if (await olderThan(full, cutoff)) {
      await rm(full, { recursive: true, force: true }).catch(() => {});
    }
  }
}

async function runPrune(): Promise<void> {
  const cutoff = Date.now() - DATA_TTL_MS;

  await pruneDir(ASSETS_DIR, cutoff, async (file) => {
    const id = path.basename(file, ".json");
    await rm(file, { force: true });
    if (isValidId(id)) {
      await rm(path.join(MEDIA_DIR, `${id}.mp4`), { force: true }).catch(() => {});
      await rm(path.join(THUMB_DIR, `${id}.jpg`), { force: true }).catch(() => {});
    }
  });

  await pruneDir(MEDIA_DIR, cutoff, (file) => rm(file, { force: true }));
  await pruneDir(THUMB_DIR, cutoff, (file) => rm(file, { force: true }));

  await pruneJobs(cutoff);

  const tmpCutoff = Date.now() - 60 * 60 * 1000;
  await pruneDir(TMP_DIR, tmpCutoff, (file) =>
    rm(file, { recursive: true, force: true })
  );
}

/** Lanza la limpieza como máximo cada 10 minutos, sin bloquear la respuesta. */
export function pruneExpiredSoon(): void {
  const now = Date.now();
  if (running || now - lastRun < 10 * 60 * 1000) return;
  running = true;
  lastRun = now;
  void runPrune()
    .catch(() => {})
    .finally(() => {
      running = false;
    });
}
