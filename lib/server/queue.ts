/** Limitador de concurrencia en memoria (compartido entre hot reloads de dev). */
const KEY = Symbol.for("stickerbeat.limiter");

type Limiter = {
  active: number;
  queue: Array<() => void>;
  max: number;
};

function getLimiter(max: number): Limiter {
  const globalObject = globalThis as typeof globalThis & { [KEY]?: Limiter };
  if (!globalObject[KEY]) {
    globalObject[KEY] = { active: 0, queue: [], max };
  }
  return globalObject[KEY];
}

export function withLimit<T>(max: number, fn: () => Promise<T>): Promise<T> {
  const limiter = getLimiter(max);
  limiter.max = max;

  return new Promise<T>((resolve, reject) => {
    const task = () => {
      limiter.active += 1;
      fn()
        .then(resolve, reject)
        .finally(() => {
          limiter.active -= 1;
          const next = limiter.queue.shift();
          if (next) next();
        });
    };

    if (limiter.active < limiter.max) task();
    else limiter.queue.push(task);
  });
}

function envCount(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(4, Math.round(value));
}

export const downloadLimit = <T>(fn: () => Promise<T>) =>
  withLimit(envCount("STICKERBEAT_DOWNLOAD_CONCURRENCY", 2), fn);
export const renderLimit = <T>(fn: () => Promise<T>) =>
  withLimit(envCount("STICKERBEAT_RENDER_CONCURRENCY", 2), fn);
