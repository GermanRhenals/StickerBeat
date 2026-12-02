import { OUTPUT_FILES, getJobFile } from "@/lib/server/jobs";
import { serveFile } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ jobId: string; file: string }> };

async function handler(request: Request, context: Context): Promise<Response> {
  const { jobId, file } = await context.params;

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "Range",
      },
    });
  }

  const info = await getJobFile(jobId, file);

  if (!info) {
    return Response.json(
      { error: "Archivo no encontrado." },
      {
        status: 404,
        headers: { "Access-Control-Allow-Origin": "*" },
      }
    );
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const mime = OUTPUT_FILES[file];

  return serveFile(request, info.path, info.size, {
    contentType: mime,
    downloadName: download ? `stickerbeat-${jobId}.${file.split(".").pop()}` : undefined,
    cacheControl: "private, max-age=3600",
    cors: true,
  });
}

export const GET = handler;
export const HEAD = handler;
export const OPTIONS = handler;
