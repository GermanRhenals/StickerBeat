import { createAssetFromUrl, toPublicAsset } from "@/lib/server/assets";
import { apiError } from "@/lib/server/errors";
import { pruneExpiredSoon } from "@/lib/server/prune";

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
    const asset = await createAssetFromUrl(body.url);
    return Response.json({ asset: toPublicAsset(asset) });
  } catch (error) {
    return apiError(error, "No se pudo preparar el video.");
  }
}
