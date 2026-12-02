import { getResolveJob } from "@/lib/server/resolve-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ jobId: string }> };

export async function GET(_request: Request, context: Context) {
  const { jobId } = await context.params;
  const job = getResolveJob(jobId);

  if (!job) {
    return Response.json(
      { error: "La solicitud ya no está disponible. Inténtalo de nuevo." },
      { status: 404 }
    );
  }

  return Response.json(job);
}
