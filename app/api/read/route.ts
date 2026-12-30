import { DocumentError } from "@/lib/documents/error";
import { SOURCE_ROOM } from "@/lib/engine/sources";
import { readPage } from "@/lib/page-reader";
import { rateLimit, readJsonBody, refuseCrossSite } from "@/lib/request-guard";

const READS = 15;

/** Opens one link and gives its text back. */
export async function POST(request: Request) {
  const blocked = refuseCrossSite(request) ?? rateLimit(request, READS, "read");
  if (blocked) return blocked;

  try {
    const { url, locale, room } = await readJsonBody<{
      url?: unknown;
      locale?: unknown;
      room?: unknown;
    }>(request, 5_000);
    if (typeof url !== "string") throw new DocumentError("address");
    const page = await readPage(url, {
      locale: locale === "fr" ? "fr" : "en",
      room: typeof room === "number" ? Math.min(room, SOURCE_ROOM) : SOURCE_ROOM,
    });
    return Response.json(page);
  } catch (cause) {
    const reason = cause instanceof DocumentError ? cause.reason : "refused";
    return Response.json({ error: "page not read", reason }, { status: 422 });
  }
}
