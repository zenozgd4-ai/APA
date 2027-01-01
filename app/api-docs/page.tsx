export const metadata = { title: "API — Advanced Prompt Engine" };

const ENDPOINT = "https://apa-lake-seven.vercel.app/api/optimize";

export default function ApiDocsPage() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-semibold">Use the engine from your code (API)</h1>
      <p className="mt-4">
        One REST endpoint runs the same deterministic engine as the Studio and
        the MCP server: send a task, receive the assembled prompt, its quality
        score, the faults to fix, and the questions that would strengthen it.
        No AI call, no key, instant.
      </p>
      <h2 className="mt-8 text-xl font-semibold">Endpoint</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`POST ${ENDPOINT}`}</pre>
      <p className="mt-2">
        JSON in, JSON out. No authentication. Rate limit: 120 requests per
        minute per IP; over the limit the API answers <code>429</code>.
      </p>
      <h2 className="mt-8 text-xl font-semibold">curl</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`curl -X POST ${ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{
    "task": "Write an email to my colleague about the meeting",
    "locale": "en",
    "context": "Meeting moved to Friday 10:00, she must confirm",
    "constraints": ["Under 120 words"],
    "output_format": "markdown"
  }'`}</pre>
      <h2 className="mt-8 text-xl font-semibold">JavaScript</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`const res = await fetch("${ENDPOINT}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    task: "Write an email to my colleague about the meeting",
    locale: "en",
    context: "Meeting moved to Friday 10:00, she must confirm",
  }),
});
const result = await res.json();
console.log(result.prompt, result.score, result.questions);`}</pre>
      <h2 className="mt-8 text-xl font-semibold">Request fields</h2>
      <p className="mt-2">
        Required: <code>task</code> (string). Optional: <code>locale</code>{" "}
        (<code>en</code> or <code>fr</code>), <code>context</code>,{" "}
        <code>details</code> (answers to returned questions, by question id),{" "}
        <code>role</code>, <code>constraints</code> (array of strings),{" "}
        <code>examples</code> (array of <code>{`{input, output}`}</code>),{" "}
        <code>sources</code> (array of <code>{`{title, body}`}</code>),{" "}
        <code>output_format</code> (<code>free</code>, <code>markdown</code>,{" "}
        <code>list</code>, <code>table</code>, <code>json</code>),{" "}
        <code>json_schema</code>, <code>techniques</code>.
      </p>
      <h2 className="mt-8 text-xl font-semibold">Response</h2>
      <pre className="mt-2 overflow-x-auto rounded bg-black/5 p-3">{`{
  "prompt": "…the assembled prompt, ready to send to the model…",
  "score": 100,
  "gauges": { "clarity": 100, "assembly": 100, "reliability": 100, "load": 55 },
  "estimated_tokens": 123,
  "task_kind": "general",
  "ring_closed": true,
  "pieces": { "task": "placed", "role": "neutral", "…": "…" },
  "faults": [],
  "questions": [],
  "techniques": ["…"],
  "note": "Prompt is ready to send to the model."
}`}</pre>
      <p className="mt-2">
        A neutral piece is not needed for the task; do not force it. If{" "}
        <code>questions</code> come back and you know the answers, call again
        with <code>details</code> filled for a stronger prompt. Errors answer{" "}
        <code>{`{"error": "…"}`}</code> with status <code>400</code> (invalid
        JSON, missing <code>task</code>), <code>413</code> (payload too large)
        or <code>429</code> (rate limited).
      </p>
    </main>
  );
}
