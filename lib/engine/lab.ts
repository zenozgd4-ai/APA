import { assembleNaive, assemblePrompt } from "./assemble";
import { scorePrompt } from "./diagnose";
import { optimizeSpec, withAllParts } from "./optimize";
import { cloneSpec } from "./spec";
import type { Locale, PromptSpec } from "./types";

export type LabVariant = {
  id: string;
  name: Record<Locale, string>;
  prompt: string;
  score: number;
  /** It sends the request as it was written: running it next to the direct prompt proves nothing. */
  asWritten: boolean;
};

export function buildLabVariants(current: PromptSpec): LabVariant[] {
  const spec = withAllParts(current);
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
        name: { en: "Direct prompt", fr: "Prompt direct" },
        prompt: naive,
        spec: { ...cloneSpec(spec), techniques: [], role: "", constraints: [] },
      },
      {
        id: "guided",
        name: { en: "Role + guardrails", fr: "Rôle + garde-fous" },
        prompt: assemblePrompt(guided),
        spec: guided,
      },
      {
        id: "reasoning",
        name: { en: "Directed reasoning", fr: "Raisonnement dirigé" },
        prompt: assemblePrompt(reasoning),
        spec: reasoning,
      },
      {
        id: "full",
        name: { en: "Full engine", fr: "Moteur complet" },
        prompt: assemblePrompt(full),
        spec: full,
      },
    ];

  return variants.map((variant) => ({
    id: variant.id,
    name: variant.name,
    prompt: variant.prompt,
    score: scorePrompt(variant.spec, variant.prompt).total,
    asWritten: variant.id !== "naive" && variant.prompt === naive,
  }));
}
