import { stat } from "node:fs/promises";
import { getThumbPath } from "@/lib/server/assets";
import { isValidId } from "@/lib/server/paths";
import { serveFile } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function handler(request: Request, context: Context): Promise<Response> {
  const { id } = await context.params;
  if (!isValidId(id)) {
    return Response.json({ error: "Miniatura no encontrada." }, { status: 404 });
  }

  const file = getThumbPath(id);
  try {
    const info = await stat(file);
    return serveFile(request, file, info.size, {
      contentType: "image/jpeg",
      cacheControl: "private, max-age=3600",
    });
  } catch {
    return Response.json({ error: "Miniatura no encontrada." }, { status: 404 });
  }
}

export const GET = handler;
export const HEAD = handler;
