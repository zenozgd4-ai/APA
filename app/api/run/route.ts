import { assemblePrompt } from "@/lib/engine/assemble";
import { pagesToRead } from "@/lib/engine/sources";
import type { PromptSpec } from "@/lib/engine/types";
import { opensPages, ProviderError, runPrompt, type Refusal } from "@/lib/models";
import { visitorKey } from "@/lib/providers";
import { rateLimit, readJsonBody, refuseCrossSite } from "@/lib/request-guard";

/** Runs that open web pages cost more, so fewer are allowed each minute. */
const PAGE_RUNS = 6;

function refused(refusal?: Refusal) {
  return Response.json({ error: "model did not answer", refusal }, { status: 502 });
}

export async function POST(request: Request) {
  const blocked = refuseCrossSite(request) ?? rateLimit(request);
  if (blocked) return blocked;

  try {
    const body = await readJsonBody<{
      spec?: PromptSpec;
      prompt?: string;
      own?: { key?: unknown; service?: unknown };
    }>(request);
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
    const own = body.own ? visitorKey(body.own) : undefined;
    if (own === null) return refused("key");
    if (opensPages(own) && pagesToRead(body.spec, assembled).open.length > 0) {
      const limited = rateLimit(request, PAGE_RUNS, "pages");
      if (limited) return limited;
    }
    try {
      return Response.json(await runPrompt(body.spec, assembled, own));
    } catch (cause) {
      if (!(cause instanceof ProviderError)) throw cause;
      // The state of the site's own account is not the visitor's business.
      return refused(own ? cause.refusal : undefined);
    }
  } catch {
    return Response.json({ error: "run failed" }, { status: 400 });
  }
}
