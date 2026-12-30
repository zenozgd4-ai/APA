import { detectTaskKind } from "./detect";
import { TECHNIQUES } from "./techniques";
import type { Locale, PromptSpec, TaskKind, TechniqueId } from "./types";

export { detectTaskKind };

/**
 * Several paths and repeated attempts are never advised on their own: they made answers about
 * twice as long, and no better. They stay available by hand.
 */
export function recommendTechniques(spec: PromptSpec): TechniqueId[] {
  const kind = detectTaskKind(spec.task);
  const recommended = new Set<TechniqueId>(["role", "constraints", "structured"]);

  if (kind === "reasoning") {
    recommended.add("cot");
  }
  if (kind === "analysis") {
    recommended.add("cot");
    recommended.add("chaining");
  }
  if (kind === "extraction" || kind === "classification") {
    recommended.add("fewShot");
  }
  if (kind === "writing") {
    recommended.add("fewShot");
    recommended.add("meta");
  }
  if (kind === "factual" || spec.documents.some((doc) => doc.body.trim())) {
    recommended.add("rag");
    recommended.add("constraints");
  }
  if (spec.task.trim().length > 280) {
    recommended.add("chaining");
  }
  if (spec.examples.some((example) => example.input.trim() && example.output.trim())) {
    recommended.add("fewShot");
  }
  if (!spec.task.trim()) {
    recommended.add("meta");
  }
  return TECHNIQUES.map((technique) => technique.id).filter((id) =>
    recommended.has(id),
  );
}

export function kindLabel(kind: TaskKind, locale: Locale): string {
  const labels: Record<TaskKind, Record<Locale, string>> = {
    reasoning: { en: "Reasoning", fr: "Raisonnement" },
    analysis: { en: "Analysis", fr: "Analyse" },
    extraction: { en: "Extraction", fr: "Extraction" },
    writing: { en: "Writing", fr: "Rédaction" },
    classification: { en: "Classification", fr: "Classification" },
    factual: { en: "Factual", fr: "Factuel" },
    general: { en: "General", fr: "Général" },
  };
  return labels[kind][locale];
}
