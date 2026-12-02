import { mediaFileInfo } from "@/lib/server/assets";
import { serveFile } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function handler(request: Request, context: Context): Promise<Response> {
  const { id } = await context.params;
  const info = await mediaFileInfo(id);

  if (!info) {
    return Response.json({ error: "Video no encontrado." }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";

  return serveFile(request, info.file, info.size, {
    contentType: "video/mp4",
    downloadName: download ? `video-${id}.mp4` : undefined,
    cacheControl: "private, max-age=3600",
  });
}

export const GET = handler;
export const HEAD = handler;
