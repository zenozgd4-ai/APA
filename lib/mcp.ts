import { assemblePrompt } from "./engine/assemble";
import { scorePrompt } from "./engine/diagnose";
import { optimizeSpec } from "./engine/optimize";
import { questionsFor } from "./engine/questions";
import { ringClosed, ringStates } from "./engine/ring";
import { createId, emptySpec } from "./engine/spec";
import type { Locale, OutputFormat, PromptSpec, TechniqueId } from "./engine/types";

const TECHNIQUES: TechniqueId[] = ["cot","fewShot","role","chaining","tot","selfConsistency","constraints","structured","meta","rag"];
const FORMATS: OutputFormat[] = ["free","markdown","list","table","json"];

function str(v: unknown, max = 20000): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
function strList(v: unknown, maxItems = 30): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, maxItems).map((x) => x.slice(0, 4000)) : [];
}

export function specFromArgs(args: Record<string, unknown>): PromptSpec {
  const locale: Locale = args.locale === "fr" ? "fr" : "en";
  const spec = emptySpec(locale);
  spec.task = str(args.task, 50000);
  if (str(args.role)) spec.role = str(args.role, 1000);
  const details: Record<string, string> = {};
  if (str(args.context)) details.context = str(args.context);
  if (args.details && typeof args.details === "object" && !Array.isArray(args.details)) {
    for (const [k, v] of Object.entries(args.details as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) details[k.slice(0, 60)] = v.slice(0, 8000);
    }
  }
  if (Object.keys(details).length) spec.details = details;
  const constraints = strList(args.constraints);
  if (constraints.length) spec.constraints = [...constraints, ...spec.constraints];
  if (Array.isArray(args.examples)) {
    spec.examples = args.examples.slice(0, 10).flatMap((e) => {
      if (!e || typeof e !== "object") return [];
      const o = e as Record<string, unknown>;
      const input = str(o.input, 8000), output = str(o.output, 8000);
      return input || output ? [{ id: createId(), input, output }] : [];
    });
  }
  const sources: { title: string; body: string }[] = [];
  if (Array.isArray(args.sources)) {
    for (const s of args.sources.slice(0, 10)) {
      if (typeof s === "string" && s.trim()) sources.push({ title: "Source", body: s.slice(0, 50000) });
      else if (s && typeof s === "object") {
        const o = s as Record<string, unknown>;
        if (str(o.body)) sources.push({ title: str(o.title, 200) || "Source", body: str(o.body, 50000) });
      }
    }
  }
  spec.documents = sources.map((s) => ({ id: createId(), ...s }));
  if (typeof args.output_format === "string" && FORMATS.includes(args.output_format as OutputFormat)) {
    spec.outputFormat = args.output_format as OutputFormat;
  }
  if (str(args.json_schema)) spec.jsonSchema = str(args.json_schema, 8000);
  if (Array.isArray(args.techniques)) {
    const wanted = args.techniques.filter((t): t is TechniqueId => TECHNIQUES.includes(t as TechniqueId));
    if (wanted.length) spec.techniques = Array.from(new Set([...spec.techniques, ...wanted]));
  }
  return spec;
}

export function optimizePrompt(args: Record<string, unknown>) {
  const base = specFromArgs(args);
  if (!base.task.trim()) throw new Error("task is required");
  const spec = optimizeSpec(base);
  const prompt = assemblePrompt(spec);
  const score = scorePrompt(spec, prompt);
  const pieces = ringStates(spec, score);
  const answered = new Set(Object.keys(spec.details ?? {}));
  const questions = questionsFor(spec.task)
    .filter((q) => !answered.has(q.id))
    .map((q) => ({ id: q.id, question: q.ask[spec.locale] }));
  return {
    prompt,
    score: score.total,
    gauges: score.gauges,
    estimated_tokens: score.tokens,
    task_kind: score.kind,
    ring_closed: ringClosed(pieces),
    pieces: Object.fromEntries(Object.entries(pieces).map(([id, p]) => [id, p.state])),
    faults: score.repairs.map((r) => ({ id: r.id, title: r.title, hint: r.hint, gain: r.gain })),
    questions,
    techniques: spec.techniques,
    note: score.repairs.length
      ? "Faults remain (see faults): resolve them before sending, e.g. contradictory constraints need the user to choose which one stands."
      : questions.length
        ? "Answer the questions via details/context and call again for a stronger prompt. Neutral pieces are not needed for this task; do not force them."
        : "Prompt is ready to send to the model.",
  };
}

export const TOOLS = [
  {
    name: "optimize_prompt",
    description:
      "Assemble a precise prompt from a task using the Advanced Prompt Engine deterministic rules (no AI call, free, instant). Returns the assembled prompt, quality score 0-100, four gauges, ring piece states, faults with fixes, and unanswered questions that would strengthen it. Call before any important model task; if questions are returned and you know the answers, call again with details/context filled.",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", description: "The task or request, as written." },
        locale: { type: "string", enum: ["en", "fr"], description: "Prompt language. Default en." },
        context: { type: "string", description: "Situation, facts, constraints of the case." },
        details: { type: "object", additionalProperties: { type: "string" }, description: "Answers to returned questions, by question id." },
        role: { type: "string", description: "Optional role for the model; the engine suggests one otherwise." },
        constraints: { type: "array", items: { type: "string" }, description: "Rules the answer must respect." },
        examples: {
          type: "array",
          items: { type: "object", properties: { input: { type: "string" }, output: { type: "string" } }, required: ["input", "output"] },
          description: "Few-shot examples.",
        },
        sources: {
          type: "array",
          items: { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["body"] },
          description: "Source texts the answer must stay grounded in.",
        },
        output_format: { type: "string", enum: FORMATS },
        json_schema: { type: "string", description: "JSON schema text when output_format is json." },
        techniques: { type: "array", items: { type: "string", enum: TECHNIQUES }, description: "Extra techniques to force on." },
      },
      required: ["task"],
    },
  },
];
