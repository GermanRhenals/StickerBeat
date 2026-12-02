import path from "node:path";
import { mkdirSync } from "node:fs";

const ROOT = process.cwd();

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT, ".data");

export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const THUMB_DIR = path.join(DATA_DIR, "thumbs");
export const ASSETS_DIR = path.join(DATA_DIR, "assets");
export const JOBS_DIR = path.join(DATA_DIR, "jobs");
export const TMP_DIR = path.join(DATA_DIR, "tmp");
export const TOOLS_DIR = path.join(ROOT, ".tools");

export function ensureDataDirs(): void {
  for (const dir of [DATA_DIR, MEDIA_DIR, THUMB_DIR, ASSETS_DIR, JOBS_DIR, TMP_DIR]) {
    mkdirSync(dir, { recursive: true });
  }
}

/** Los IDs son hexadecimales de 16 caracteres, generados en el servidor. */
export const ID_PATTERN = /^[a-f0-9]{16}$/;

export function isValidId(id: string | undefined | null): id is string {
  return typeof id === "string" && ID_PATTERN.test(id);
}

export function isValidJobId(id: string | undefined | null): id is string {
  return typeof id === "string" && ID_PATTERN.test(id);
}
