import { apiError } from "@/lib/server/errors";
import { pruneExpiredSoon } from "@/lib/server/prune";
import { startResolveJob } from "@/lib/server/resolve-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 900;

type Body = { url?: unknown };

export async function POST(request: Request) {
  pruneExpiredSoon();

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json(
      { error: "El cuerpo de la petición no es JSON válido.", code: "BAD_JSON" },
      { status: 400 }
    );
  }

  if (typeof body.url !== "string" || !body.url.trim()) {
    return Response.json(
      { error: "Pega un enlace de video.", code: "EMPTY_URL" },
      { status: 400 }
    );
  }

  try {
    const jobId = startResolveJob(body.url);
    return Response.json({ jobId }, { status: 202 });
  } catch (error) {
    return apiError(error, "No se pudo preparar el video.");
  }
}
