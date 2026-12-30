import { assemblePrompt } from "@/lib/engine/assemble";
import { pagesToRead } from "@/lib/engine/sources";
import type { PromptSpec } from "@/lib/engine/types";
import { opensPages, ProviderError, runPrompt } from "@/lib/models";
import { rateLimit, readJsonBody, refuseCrossSite } from "@/lib/request-guard";

/** Runs that open web pages cost more, so fewer are allowed each minute. */
const PAGE_RUNS = 6;

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request) ?? rateLimit(request);
  if (blocked) return blocked;

  try {
    const body = await readJsonBody<{ spec?: PromptSpec; prompt?: string }>(request);
    if (!body.spec || typeof body.spec.task !== "string") {
      return Response.json({ error: "invalid spec" }, { status: 400 });
    }
    const assembled =
      typeof body.prompt === "string" && body.prompt.trim()
        ? body.prompt
        : assemblePrompt(body.spec);
    if (assembled.length > 16_000) {
      return Response.json({ error: "prompt too long" }, { status: 413 });
    }
    if (opensPages() && pagesToRead(body.spec, assembled).open.length > 0) {
      const refused = rateLimit(request, PAGE_RUNS, "pages");
      if (refused) return refused;
    }
    const result = await runPrompt(body.spec, assembled);
    return Response.json(result);
  } catch (cause) {
    if (cause instanceof ProviderError) {
      return Response.json({ error: "model did not answer" }, { status: 502 });
    }
    return Response.json({ error: "run failed" }, { status: 400 });
  }
}
