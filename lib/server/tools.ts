import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { TOOLS_DIR } from "./paths";

export type ToolName = "ffmpeg" | "ffprobe" | "yt-dlp";

const ENV_KEYS: Record<ToolName, string[]> = {
  ffmpeg: ["FFMPEG_PATH", "FFMPEG_BIN"],
  ffprobe: ["FFPROBE_PATH", "FFPROBE_BIN"],
  "yt-dlp": ["YTDLP_PATH", "YT_DLP_PATH"],
};

const EXE = process.platform === "win32" ? ".exe" : "";

/**
 * Devuelve la ruta preferida de una herramienta. Si no está en .tools,
 * devuelve el nombre pelado para que el sistema la busque en el PATH.
 */
export function toolPath(name: ToolName): string {
  for (const key of ENV_KEYS[name]) {
    const value = process.env[key];
    if (value && existsSync(value)) return value;
  }

  const local = path.join(TOOLS_DIR, name + EXE);
  if (existsSync(local)) return local;

  return name;
}

export type RunOptions = {
  timeoutMs?: number;
  cwd?: string;
  signal?: AbortSignal;
  onStderr?: (chunk: string) => void;
};

export class ProcessError extends Error {
  code: string;
  stderr: string;

  constructor(message: string, code: string, stderr = "") {
    super(message);
    this.name = "ProcessError";
    this.code = code;
    this.stderr = stderr;
  }
}

const MAX_STDOUT = 24 * 1024 * 1024;
const MAX_STDERR = 256 * 1024;

export function runProcess(
  bin: string,
  args: string[],
  options: RunOptions = {}
): Promise<{ stdout: string; stderr: string }> {
  const { timeoutMs = 120_000, cwd, signal, onStderr } = options;

  return new Promise((resolve, reject) => {
    let settled = false;
    let stdout = "";
    let stderr = "";
    let timer: NodeJS.Timeout | undefined;

    const child = spawn(bin, args, {
      cwd,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // ignorar
        }
        finish(() =>
          reject(
            new ProcessError(
              "La operación tardó demasiado. Prueba con un video más corto.",
              "TIMEOUT",
              stderr
            )
          )
        );
      }, timeoutMs);
    }

    const onAbort = () => {
      try {
        child.kill("SIGKILL");
      } catch {
        // ignorar
      }
      finish(() =>
        reject(new ProcessError("Operación cancelada.", "ABORTED", stderr))
      );
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_STDOUT) {
        stdout += chunk.toString("utf8");
        if (stdout.length > MAX_STDOUT) stdout = stdout.slice(0, MAX_STDOUT);
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      if (stderr.length < MAX_STDERR) {
        stderr += text;
        if (stderr.length > MAX_STDERR) stderr = stderr.slice(-MAX_STDERR);
      }
      onStderr?.(text);
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      signal?.removeEventListener("abort", onAbort);
      const missing = err.code === "ENOENT";
      finish(() =>
        reject(
          new ProcessError(
            missing
              ? `No se encontró "${path.basename(bin)}". Ejecuta "npm run setup:tools" para instalarlo.`
              : err.message,
            missing ? "TOOL_NOT_FOUND" : "SPAWN_ERROR",
            stderr
          )
        )
      );
    });

    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      finish(() => {
        if (code === 0) {
          resolve({ stdout, stderr });
        } else {
          reject(
            new ProcessError(
              `El proceso terminó con código ${code}.`,
              "PROCESS_FAILED",
              stderr
            )
          );
        }
      });
    });
  });
}

export async function toolVersion(name: ToolName): Promise<string | undefined> {
  const args = name === "yt-dlp" ? ["--version"] : ["-version"];
  try {
    const { stdout, stderr } = await runProcess(toolPath(name), args, {
      timeoutMs: 15_000,
    });
    const first = (stdout || stderr).split(/\r?\n/).find((line) => line.trim());
    return first?.trim();
  } catch {
    return undefined;
  }
}
