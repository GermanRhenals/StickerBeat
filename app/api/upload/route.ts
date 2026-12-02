import {
  createAssetFromUpload,
  toPublicAsset,
} from "@/lib/server/assets";
import { apiError } from "@/lib/server/errors";
import { ProcessError } from "@/lib/server/tools";
import { pruneExpiredSoon } from "@/lib/server/prune";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 900;

export async function POST(request: Request) {
  pruneExpiredSoon();

  try {
    const form = await request.formData();
    const file = form.get("file");

    if (!file || typeof file === "string") {
      throw new ProcessError("Selecciona un archivo de video.", "EMPTY_FILE");
    }

    if (!(file instanceof File)) {
      throw new ProcessError("El archivo recibido no es válido.", "EMPTY_FILE");
    }

    const asset = await createAssetFromUpload(file);
    return Response.json({ asset: toPublicAsset(asset) });
  } catch (error) {
    return apiError(error, "No se pudo procesar el archivo subido.");
  }
}
