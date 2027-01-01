# Advanced Prompt Engine

A workbench for advanced prompt engineering. It gathers ten techniques in one studio: chain-of-thought, few-shot examples, role prompting, prompt chaining, tree of thoughts, self-consistency, constraints, structured output, meta-prompting, and retrieval-style grounding.

The interface defaults to English. French is available from the language switch in the header.

## Design

The studio is drawn as a ring. The task sits in the middle, and six pieces stand around it, clockwise from the top: Role, Context (sources and the answers to the small questions), Examples, Method (chain-of-thought, tree of thoughts, self-consistency, chaining, and meta-prompting), Rules, and Format. The ten techniques stay available, grouped under those names in the parts list.

The ring assembles itself while you write. A piece whose text really goes into the prompt stands in colour, in its place. A piece this request does not need stays pale grey and never stops the ring from closing: an everyday request does not need all six pieces, and rules it does not need do not improve the answer. A faulty piece is red, set apart from the ring, and marked ⚠; pressing it runs its repair. Pressing any other piece lights up the sections it wrote in the assembled prompt. While the prompt runs, a closed ring turns and its names fade; if a fault remains, only the centre pulses, and the request is sent either way. When the system asks for reduced motion, nothing turns or slides.

The ring, the logo, and the styles were written for this project as SVG and CSS. It uses no third-party template or image. The fonts are Archivo and Red Hat Mono, both under the SIL Open Font License.

## What it does

- **Studio**: write a task, turn techniques on, and assemble a full prompt.
- **Dials**: the quality score, and the four readings it is made of: clarity, assembly, reliability, and load. Each lost point is listed with a fix. The dials apply fixed rules to the prompt (`lib/engine/diagnose.ts`); they do not judge a model's answer.
- **Auto-optimize**: the engine recommends techniques for the task type and rewrites the success criteria.
- **Your case**: two or three short, optional questions chosen by rules, without any AI. The answers go in the prompt. With no answer, an everyday request is sent as it was written, and the score says what is missing.
- **Professional work**: a system prompt, a plan, a document, a text to publish, code, sorting, or extraction each get their own questions.
- **Texts that change**: write `{{message}}` in the task, save the prompt once, and fill it with another text each time.
- **Chains**: split the task into sequential steps, where each step output feeds the next. Run one step, or all of them in order. The steps are saved in the browser, one list per language.
- **Sums**: the additions written in an answer are checked by the site. A wrong total is shown with the right one, and can be sent back to be corrected.
- **Lab**: compare a direct prompt with stronger styles on the same task, and try a reusable prompt on up to five examples with known answers.
- **Library**: save versions in the browser, with JSON export and import.
- **Guide**: explain each technique and when to use it.

Visitors can use their own key: the key button at the top of each page takes one for any service listed below. It is kept in their browser, for the tab only unless they choose to keep it, and sent with each run to call that service. The server does not store or log it, and never replaces it with the site's key when it fails.

For visitors without a key, the site uses its own if there is one, and returns a local sample otherwise. To give the site a key, add one as an environment variable, under any name: the app recognises the service from the key itself, or from a variable name such as `MISTRAL_API_KEY`. It knows OpenAI, Anthropic, Gemini, NVIDIA, OpenRouter, Mistral, Groq, DeepSeek, xAI, Perplexity, Cerebras, Together, and Hugging Face (`lib/providers.ts`). With several keys, the first service in that file is used. For any other service with an OpenAI-compatible API, set `AI_API_KEY` and `AI_BASE_URL`. `AI_MODEL` is optional and picks the model, except for Claude. Without it, the app tries a few models, then asks the service for its list and takes a light one. Redeploy after changing a variable. Every result is marked as a sample or as a real answer, and a call that fails shows an error instead of a sample.

Every model can use links and documents, because the app turns them into text first.

- **Documents**: visitors attach files from their phone or computer: PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, HTML, text, and pictures or scans. They are read in the browser (`lib/documents`), and only their text goes with the prompt. Pictures and scanned pages, 20 at most in one file, go through text recognition in French, English, and Arabic. Its files are copied to `public/ocr` by `scripts/ocr-files.mjs` before each build. Old `.doc`, `.xls`, `.ppt`, and `.rtf` files have to be saved in a recent format first.
- **Links**: during a live run, the server opens the pages and documents linked in a source or in the task, five at most, and puts their text before the prompt (`lib/page-reader.ts`). "Read the link" does the same ahead of time, through `/api/read`. The server only connects to public addresses, on the usual ports, for 15 seconds and 20 MB at most. The result lists the pages that were read and the ones that were not.

Each live run also tells the model today's date where the visitor is (`lib/today.ts`): a model does not know it. It is not part of the prompt shown on the page.

A prompt can hold 340,000 characters, about 100 pages. What does not fit is cut, and the text says so. Set a monthly spending limit with your AI service: the limits in this app count requests per visitor and per server instance, not money.

## Run locally

```bash
npm install
npm run dev -- --hostname 127.0.0.1 --port 43187
```

Then open `http://127.0.0.1:43187`.

## Build

```bash
npm run build
npm start -- --hostname 127.0.0.1 --port 43187
```

## MCP server for agents

The site is also a stateless Streamable HTTP MCP server at `/api/mcp` (docs page: `/mcp`). One tool, `optimize_prompt`: send `task` plus optional `locale` (`en`/`fr`), `context`, `details`, `role`, `constraints`, `examples`, `sources`, `output_format`, `json_schema`, `techniques`; receive the assembled prompt, score, gauges, ring piece states, faults, and unanswered questions. Deterministic rules, no AI call, no key. Connect any MCP client with the server URL `https://apa-lake-seven.vercel.app/api/mcp`.

## REST API

`POST /api/optimize` (docs page: `/api-docs`) runs the same engine with the same request fields and the same return shape as `optimize_prompt`, for any program that speaks HTTP. No authentication; rate limit 120 requests/minute per IP.

## Agent skill

`/skill` offers a downloadable `SKILL.md` (also at `GET /api/skill`): instructions an agent reads once to call `optimize_prompt` or the REST API before important tasks, ask the returned questions instead of inventing, and never force a neutral piece.

## License

Advanced Prompt Engine is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) for the full text.
