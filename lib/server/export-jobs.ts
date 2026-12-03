import { randomBytes } from "node:crypto";
import type {
  ApiError,
  Asset,
  ExportJobStatus,
  ExportRequest,
} from "@/lib/shared/types";
import { apiError } from "./errors";
import { createExportJob } from "./jobs";

type ExportJob = {
  createdAt: number;
  status: ExportJobStatus;
};

const JOB_TTL_MS = 60 * 60 * 1000;
const jobs = new Map<string, ExportJob>();

function pruneJobs(): void {
  const expiredBefore = Date.now() - JOB_TTL_MS;
  for (const [jobId, job] of jobs) {
    if (job.createdAt < expiredBefore) jobs.delete(jobId);
  }
}

/**
 * Genera los archivos en segundo plano y devuelve un id para consultar el
 * estado. Así el navegador no mantiene abierta una petición durante minutos,
 * algo que los proxies de hosting suelen cortar con un 502.
 */
export function startExportJob(
  asset: Asset,
  request: ExportRequest
): string {
  pruneJobs();
  const jobId = randomBytes(8).toString("hex");
  const job: ExportJob = {
    createdAt: Date.now(),
    status: { state: "processing" },
  };
  jobs.set(jobId, job);

  void createExportJob(asset, request)
    .then((result) => {
      job.status = { state: "completed", result };
    })
    .catch(async (error: unknown) => {
      const response = apiError(error, "No se pudo generar el sticker.");
      const payload = (await response.json()) as ApiError;
      job.status = { state: "failed", error: payload };
    });

  return jobId;
}

export function getExportJob(jobId: string): ExportJobStatus | null {
  pruneJobs();
  return jobs.get(jobId)?.status ?? null;
}
