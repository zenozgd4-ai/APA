import { assemblePrompt } from "@/lib/engine/assemble";
import type { PromptSpec } from "@/lib/engine/types";
import { ProviderError, runPrompt } from "@/lib/models";
import { rateLimit, readJsonBody, refuseCrossSite } from "@/lib/request-guard";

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
    const result = await runPrompt(body.spec, assembled);
    return Response.json(result);
  } catch (cause) {
    if (cause instanceof ProviderError) {
      return Response.json({ error: "model did not answer" }, { status: 502 });
    }
    return Response.json({ error: "run failed" }, { status: 400 });
  }
}
