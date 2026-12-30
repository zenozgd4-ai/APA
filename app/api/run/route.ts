import { assemblePrompt } from "@/lib/engine/assemble";
import { pagesToRead, PROMPT_LIMIT } from "@/lib/engine/sources";
import type { PromptSpec } from "@/lib/engine/types";
import { ProviderError, runPrompt, type Refusal } from "@/lib/models";
import { activeKey, visitorKey } from "@/lib/providers";
import { rateLimit, readJsonBody, refuseCrossSite } from "@/lib/request-guard";

/** Runs that open web pages take more work, so fewer are allowed each minute. */
const PAGE_RUNS = 10;
/** The prompt and the sources it was made from, with the signs that JSON adds. */
const MAX_BODY = 1_500_000;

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
      zone?: unknown;
    }>(request, MAX_BODY);
    if (!body.spec || typeof body.spec.task !== "string") {
      return Response.json({ error: "invalid spec" }, { status: 400 });
    }
    const assembled =
      typeof body.prompt === "string" && body.prompt.trim()
        ? body.prompt
        : assemblePrompt(body.spec);
    if (assembled.length > PROMPT_LIMIT) {
      return Response.json({ error: "prompt too long" }, { status: 413 });
    }
    const own = body.own ? visitorKey(body.own) : undefined;
    if (own === null) return refused("key");
    if ((own ?? activeKey()) && pagesToRead(body.spec, assembled).open.length > 0) {
      const limited = rateLimit(request, PAGE_RUNS, "pages");
      if (limited) return limited;
    }
    try {
      return Response.json(await runPrompt(body.spec, assembled, { own, zone: body.zone }));
    } catch (cause) {
      if (!(cause instanceof ProviderError)) throw cause;
      // The state of the site's own account is not the visitor's business. A long text is.
      return refused(own || cause.refusal === "long" ? cause.refusal : undefined);
    }
  } catch {
    return Response.json({ error: "run failed" }, { status: 400 });
  }
}
