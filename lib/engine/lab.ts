import { assembleNaive, assemblePrompt } from "./assemble";
import { scorePrompt } from "./analyze";
import { optimizeSpec } from "./optimize";
import { cloneSpec } from "./spec";
import type { Locale, PromptSpec } from "./types";

export type LabVariant = {
  id: string;
  name: Record<Locale, string>;
  prompt: string;
  score: number;
};

export function buildLabVariants(spec: PromptSpec): LabVariant[] {
  const naive = assembleNaive(spec.task, spec.locale);

  const guided = cloneSpec(spec);
  guided.techniques = ["role", "constraints"];

  const reasoning = cloneSpec(spec);
  reasoning.techniques = ["role", "cot", "constraints", "structured"];

  const full = optimizeSpec(cloneSpec(spec));

  const variants: { id: string; name: Record<Locale, string>; prompt: string; spec: PromptSpec }[] =
    [
      {
        id: "naive",
        name: { ar: "أمر مباشر", en: "Direct prompt" },
        prompt: naive,
        spec: { ...cloneSpec(spec), techniques: [], role: "", constraints: [] },
      },
      {
        id: "guided",
        name: { ar: "دور + قيود", en: "Role + guardrails" },
        prompt: assemblePrompt(guided),
        spec: guided,
      },
      {
        id: "reasoning",
        name: { ar: "تفكير موجّه", en: "Directed reasoning" },
        prompt: assemblePrompt(reasoning),
        spec: reasoning,
      },
      {
        id: "full",
        name: { ar: "المحرك الكامل", en: "Full engine" },
        prompt: assemblePrompt(full),
        spec: full,
      },
    ];

  return variants.map((variant) => ({
    id: variant.id,
    name: variant.name,
    prompt: variant.prompt,
    score: scorePrompt(variant.spec, variant.prompt).total,
  }));
}
