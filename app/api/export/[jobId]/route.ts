import { getExportJob } from "@/lib/server/export-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ jobId: string }> };

export async function GET(_request: Request, context: Context) {
  const { jobId } = await context.params;
  const job = getExportJob(jobId);

  if (!job) {
    return Response.json(
      {
        error: "La generación ya no está disponible. Inténtalo de nuevo.",
        code: "EXPORT_JOB_NOT_FOUND",
      },
      { status: 404 }
    );
  }

  return Response.json(job);
}
