import { detectTaskKind, namesSource } from "./detect";
import { TECHNIQUES } from "./techniques";
import type { Locale, PromptSpec, TaskKind, TechniqueId } from "./types";

export { detectTaskKind };

/** The parts each kind of task calls for, on top of the three every prompt gets. */
export const PARTS_BY_KIND: Record<TaskKind, TechniqueId[]> = {
  reasoning: ["cot"],
  analysis: ["cot", "chaining"],
  extraction: ["fewShot"],
  classification: ["fewShot"],
  writing: ["fewShot", "meta"],
  factual: ["rag"],
  general: [],
};

/** General knowledge needs no source: asking for one made models refuse to answer. */
export function needsSource(spec: PromptSpec): boolean {
  return spec.documents.some((doc) => doc.body.trim()) || namesSource(spec.task);
}

/**
 * Several paths and repeated attempts are never advised on their own: they made answers about
 * twice as long, and no better. They stay available by hand.
 */
export function recommendTechniques(spec: PromptSpec): TechniqueId[] {
  const kind = detectTaskKind(spec.task);
  const recommended = new Set<TechniqueId>([
    "role",
    "constraints",
    "structured",
    ...PARTS_BY_KIND[kind],
  ]);

  if (spec.documents.some((doc) => doc.body.trim())) recommended.add("rag");
  else if (!needsSource(spec)) recommended.delete("rag");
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
