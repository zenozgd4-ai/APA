import { optimizePrompt, TOOLS } from "@/lib/mcp";
import { rateLimit } from "@/lib/request-guard";

/**
 * Stateless Streamable HTTP MCP server. No session, no key, no AI call:
 * the deterministic engine answers. POST JSON-RPC 2.0; GET describes it.
 */
const PROTOCOL = "2025-03-26";

function rpc(id: unknown, result: unknown) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, result });
}
function rpcError(id: unknown, code: number, message: string) {
  return Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
}

export async function GET() {
  return Response.json({
    name: "advanced-prompt-engine",
    protocol: "MCP Streamable HTTP (stateless)",
    endpoint: "/api/mcp",
    tools: TOOLS.map((t) => t.name),
    docs: "/mcp",
  });
}

export async function POST(request: Request) {
  const limited = rateLimit(request, 120, "mcp");
  if (limited) return limited;
  let body: { id?: unknown; method?: string; params?: Record<string, unknown> };
  try {
    const text = await request.text();
    if (text.length > 400_000) return rpcError(null, -32600, "payload too large");
    body = JSON.parse(text);
  } catch {
    return rpcError(null, -32700, "parse error");
  }
  const { id, method, params } = body;
  switch (method) {
    case "initialize":
      return rpc(id, {
        protocolVersion: PROTOCOL,
        capabilities: { tools: {} },
        serverInfo: { name: "advanced-prompt-engine", version: "0.1.0" },
        instructions:
          "Call optimize_prompt before an important model task. Send the assembled prompt to the model. If questions are returned and you know the answers, call again with details filled.",
      });
    case "notifications/initialized":
    case "notifications/cancelled":
      return new Response(null, { status: 202 });
    case "ping":
      return rpc(id, {});
    case "tools/list":
      return rpc(id, { tools: TOOLS });
    case "tools/call": {
      const name = params?.name;
      if (name !== "optimize_prompt") return rpcError(id, -32602, `unknown tool: ${String(name)}`);
      try {
        const result = optimizePrompt((params?.arguments ?? {}) as Record<string, unknown>);
        return rpc(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
          isError: false,
        });
      } catch (error) {
        return rpc(id, {
          content: [{ type: "text", text: error instanceof Error ? error.message : "error" }],
          isError: true,
        });
      }
    }
    default:
      return rpcError(id, -32601, `method not found: ${String(method)}`);
  }
}
