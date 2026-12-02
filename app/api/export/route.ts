import { getAsset } from "@/lib/server/assets";
import { apiError } from "@/lib/server/errors";
import { createExportJob } from "@/lib/server/jobs";
import { ProcessError } from "@/lib/server/tools";
import { pruneExpiredSoon } from "@/lib/server/prune";
import type { CropMode, ExportRequest } from "@/lib/shared/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 900;

type Body = Partial<Record<keyof ExportRequest, unknown>>;

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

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

  const assetId = typeof body.assetId === "string" ? body.assetId : "";
  const start = asNumber(body.start);
  const end = asNumber(body.end);
  const focusX = asNumber(body.focusX) ?? 0.5;
  const focusY = asNumber(body.focusY) ?? 0.5;
  const fps = asNumber(body.fps) ?? 15;
  const mode = body.mode === "fit" ? "fit" : "cover";

  if (!assetId || start === null || end === null) {
    return Response.json(
      {
        error: "Faltan datos para generar el sticker.",
        code: "BAD_REQUEST",
      },
      { status: 400 }
    );
  }

  const asset = await getAsset(assetId);
  if (!asset) {
    return Response.json(
      {
        error: "El video ya no está disponible (puede haber caducado). Vuelve a cargarlo.",
        code: "ASSET_NOT_FOUND",
      },
      { status: 404 }
    );
  }

  if (start < 0 || end <= start || end > asset.duration + 0.5) {
    return Response.json(
      {
        error: "El fragmento seleccionado no es válido.",
        code: "BAD_SELECTION",
      },
      { status: 400 }
    );
  }

  try {
    const result = await createExportJob(asset, {
      assetId,
      start,
      end,
      focusX,
      focusY,
      mode: mode as CropMode,
      fps,
    });
    return Response.json({ result });
  } catch (error) {
    if (error instanceof ProcessError) {
      return apiError(error, "No se pudo generar el sticker.");
    }
    return apiError(error, "No se pudo generar el sticker.");
  }
}
