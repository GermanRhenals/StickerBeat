import { randomBytes } from "node:crypto";
import { createAssetFromUrl, toPublicAsset } from "./assets";
import { apiError } from "./errors";
import type { ApiError, ResolveJobStatus } from "@/lib/shared/types";
import { normalizeVideoUrl } from "./ytdlp";

type ResolveJob = {
  createdAt: number;
  status: ResolveJobStatus;
};

const JOB_TTL_MS = 60 * 60 * 1000;
const jobs = new Map<string, ResolveJob>();

function pruneJobs(): void {
  const expiredBefore = Date.now() - JOB_TTL_MS;
  for (const [jobId, job] of jobs) {
    if (job.createdAt < expiredBefore) jobs.delete(jobId);
  }
}

export function startResolveJob(input: string): string {
  pruneJobs();
  const url = normalizeVideoUrl(input);
  const jobId = randomBytes(8).toString("hex");
  const job: ResolveJob = {
    createdAt: Date.now(),
    status: { state: "processing" },
  };
  jobs.set(jobId, job);

  void createAssetFromUrl(url.toString())
    .then((asset) => {
      job.status = { state: "completed", asset: toPublicAsset(asset) };
    })
    .catch(async (error: unknown) => {
      const response = apiError(error, "No se pudo preparar el video.");
      const payload = (await response.json()) as ApiError;
      job.status = { state: "failed", error: payload };
    });

  return jobId;
}

export function getResolveJob(jobId: string): ResolveJobStatus | null {
  pruneJobs();
  return jobs.get(jobId)?.status ?? null;
}
