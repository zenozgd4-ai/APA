# Advanced Prompt Angine

A workbench for advanced prompt engineering. It gathers ten techniques in one studio: chain-of-thought, few-shot examples, role prompting, prompt chaining, tree of thoughts, self-consistency, constraints, structured output, meta-prompting, and retrieval-style grounding.

The interface defaults to English. French is available from the language switch in the header.

## Design

The studio is drawn as one engine, shown as a cutaway. Each technique is a part with its own place in it: the role is the block, the task the crankshaft, chain-of-thought the pistons, tree of thoughts the intake, self-consistency the flywheel, chaining the timing chain, examples the camshaft, sources the fuel injection, meta-prompting the air filter, guardrails the cylinder head, and structured output the gearbox. Some parts follow their settings: one intake branch and cylinder per path, one flywheel hole per attempt, one head bolt per rule, and one pair of gears per answer format.

While the engine is off, the parts wait apart, each in front of its place. Switched on, they close up and the engine runs. The quality score sets how fast and how smoothly it turns. A part that is empty, or that the task needs and does not have, is red, smokes, and does not move; without a task nothing turns, and without an answer format the gearbox stays in neutral. Parts the task does not need are left in bare metal. The names stand in one list beside the engine: pointing at a name, or pressing it, brings its part forward and fades the others. When the system asks for reduced motion, the parts change place without moving.

The renderer in `lib/machine`, the logo, and the styles were written for this project. It uses no third-party template or image. The fonts are Archivo and Red Hat Mono, both under the SIL Open Font License.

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
