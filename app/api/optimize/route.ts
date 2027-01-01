import { optimizePrompt } from "@/lib/mcp";
import { rateLimit } from "@/lib/request-guard";

/**
 * REST API: POST /api/optimize — same deterministic engine and same return
 * shape as the MCP optimize_prompt tool. No AI call, no key.
 * Rate limit: 120 requests/minute per IP. Docs: /api-docs
 */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS });
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET() {
  return json({
    name: "advanced-prompt-engine",
    endpoint: "/api/optimize",
    method: "POST",
    docs: "/api-docs",
    authentication: "none",
    rate_limit: "120 requests/minute per IP",
    required: ["task"],
    optional: [
      "locale",
      "context",
      "details",
      "role",
      "constraints",
      "examples",
      "sources",
      "output_format",
      "json_schema",
      "techniques",
    ],
  });
}

export async function POST(request: Request) {
  const limited = rateLimit(request, 120, "optimize");
  if (limited) return limited;
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 400_000) return json({ error: "payload too large" }, 413);
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "body must be a JSON object" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if (typeof body.task !== "string" || !body.task.trim()) {
    return json({ error: "task is required" }, 400);
  }
  try {
    return json(optimizePrompt(body));
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "error" },
      400,
    );
  }
}
