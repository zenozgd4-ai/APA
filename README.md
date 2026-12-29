# Advanced Prompt Angine

A workbench for advanced prompt engineering. It gathers ten techniques in one studio: chain-of-thought, few-shot examples, role prompting, prompt chaining, tree of thoughts, self-consistency, constraints, structured output, meta-prompting, and retrieval-style grounding.

The interface defaults to English. French is available from the language switch in the header.

## What it does

- **Studio**: write a task, turn techniques on, and assemble a full prompt with a quality score.
- **Auto-optimize**: the engine recommends techniques for the task type and rewrites the success criteria.
- **Chains**: split the task into sequential steps, where each step output feeds the next.
- **Lab**: compare a direct prompt with stronger styles on the same task.
- **Library**: save versions in the browser, with JSON export and import.
- **Guide**: explain each technique and when to use it.

Runs use local sample mode. If `ANTHROPIC_API_KEY` is set, live runs call Claude.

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
