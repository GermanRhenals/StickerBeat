export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Señal mínima para el health check del hosting.
 *
 * No ejecuta ffmpeg/ffprobe/yt-dlp: en instancias con poca CPU esos procesos
 * pueden tardar más que el timeout del health check. La comprobación real de
 * herramientas sigue viviendo en /api/health.
 */
export function GET() {
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
}
