/**
 * The downloadable agent skill (SKILL.md). One source of truth: the /skill
 * page shows it, the copy button copies it, and /api/skill downloads it.
 */
export const SKILL_MD = `---
name: advanced-prompt-engine
description: Assemble a precise prompt before an important task. Call the Advanced Prompt Engine (MCP optimize_prompt or REST API) to get the assembled prompt, its quality score, the faults to fix, and the questions that would strengthen it. Use before writing, analysis, extraction, classification, or any task where missing context would make the model invent.
---

# Advanced Prompt Engine

Before an important task, do not improvise the prompt. Assemble it with the
Advanced Prompt Engine: a deterministic rules engine (no AI call, no key,
instant) that builds the prompt piece by piece around the task — Role,
Context, Examples, Method, Rules, Format — and measures its quality.

## When to use it

- Writing that must land right the first time: emails, reports, proposals.
- Analysis or research where facts must not be invented.
- Extraction, classification, or structured output (JSON, tables).
- Any task where you notice missing context: who reads it, what facts,
  what tone, what limits.

Skip it for trivial one-line requests where nothing is missing.

## How to call it

Preferred, if the MCP server is connected: call the \`optimize_prompt\` tool
of \`advanced-prompt-engine\` (endpoint
\`https://apa-lake-seven.vercel.app/api/mcp\`, Streamable HTTP, no auth).

Otherwise call the REST API:

\`\`\`http
POST https://apa-lake-seven.vercel.app/api/optimize
Content-Type: application/json

{
  "task": "Write an email to my colleague about the meeting",
  "locale": "en",
  "context": "Meeting moved to Friday 10:00, she must confirm",
  "constraints": ["Under 120 words"],
  "output_format": "markdown"
}
\`\`\`

Required: \`task\`. Optional: \`locale\` (\`en\` or \`fr\`), \`context\`,
\`details\` (answers to returned questions, by question id), \`role\`,
\`constraints\` (array of strings), \`examples\` (array of
\`{input, output}\`), \`sources\` (array of \`{title, body}\`),
\`output_format\` (\`free\`, \`markdown\`, \`list\`, \`table\`, \`json\`),
\`json_schema\`, \`techniques\`.

## What you receive

- \`prompt\` — the assembled prompt, ready to send to the model.
- \`score\` and \`gauges\` — quality, clarity, assembly, reliability, load.
- \`ring_closed\` and \`pieces\` — each piece is \`placed\`, \`neutral\`, or
  \`fault\`.
- \`faults\` — what is missing or weak, piece by piece, with repairs.
- \`questions\` — what to ask the user instead of inventing.

## Rules

1. **Neutral is fine.** A neutral piece is not needed for this task. Never
   force every piece to be filled; excess rules do not improve the answer.
   The ring closes when nothing is in fault, not when everything is full.
2. **Ask, do not invent.** If \`questions\` come back and the answers are
   not already known, ask the user. Then call again with \`details\`
   filled by question id for a stronger prompt.
3. **Fix faults before running.** A \`fault\` piece means the prompt will
   make the model guess. Resolve it with context, constraints, or a
   question — or state the gap to the user.
4. **Use the returned prompt as written.** Do not silently rewrite it; if
   you must adapt it, say what changed and why.
5. **Report the score honestly.** A low score is information, not a
   failure to hide. If you proceed despite faults, name them.

## Example flow

1. Task: "Write an email to my colleague about the meeting."
2. Call \`optimize_prompt\` → score 57, Context in fault, 3 questions
   (who reads it, what facts, what tone).
3. Ask the user, or fill \`details\` from what you already know.
4. Call again → score 100, ring closed.
5. Run the returned prompt and deliver the result.

Docs: https://apa-lake-seven.vercel.app/mcp ·
https://apa-lake-seven.vercel.app/api-docs ·
https://apa-lake-seven.vercel.app/skill
`;
