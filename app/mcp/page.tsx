export const metadata = { title: "MCP — Advanced Prompt Engine" };

const ENDPOINT = "https://apa-lake-seven.vercel.app/api/mcp";

export default function McpPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold">Use the engine from your agent (MCP)</h1>
      <p className="mt-4">
        Advanced Prompt Engine is also an MCP server. Your agent calls{" "}
        <code>optimize_prompt</code> before an important task and receives the assembled
        prompt, its quality score, the faults to fix, and the questions that would
        strengthen it. The engine is deterministic rules: no AI call, no key, instant.
      </p>
      <h2 className="mt-8 text-xl font-semibold">Endpoint</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{ENDPOINT}</pre>
      <p className="mt-2">Streamable HTTP, stateless, no authentication.</p>
      <h2 className="mt-8 text-xl font-semibold">Connect</h2>
      <p className="mt-2">Any MCP client that takes a remote HTTP server URL:</p>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`{
  "mcpServers": {
    "advanced-prompt-engine": {
      "url": "${ENDPOINT}"
    }
  }
}`}</pre>
      <h2 className="mt-8 text-xl font-semibold">Tool: optimize_prompt</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`{
  "task": "Write an email to my colleague about the meeting",
  "locale": "en",
  "context": "Meeting moved to Friday 10:00, she must confirm",
  "constraints": ["Under 120 words"],
  "output_format": "markdown"
}`}</pre>
      <p className="mt-2">
        Optional: <code>details</code> (answers to returned questions), <code>role</code>,{" "}
        <code>examples</code>, <code>sources</code>, <code>json_schema</code>,{" "}
        <code>techniques</code>. Languages: English and French.
      </p>
      <p className="mt-2">
        Returns <code>prompt</code>, <code>score</code>, <code>gauges</code>,{" "}
        <code>ring_closed</code>, piece states, <code>faults</code> and{" "}
        <code>questions</code>. A neutral piece is not needed for the task; do not
        force it. If questions come back and you know the answers, call again with{" "}
        <code>details</code> filled.
      </p>
    </main>
  );
}
