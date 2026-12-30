import { TECHNIQUES } from "./techniques";
import type { Locale, PromptSpec, TaskKind, TechniqueId } from "./types";

const KIND_HINTS: Record<TaskKind, string[]> = {
  reasoning: [
    "solve",
    "calculate",
    "compute",
    "interest",
    "deposit",
    "compound",
    "prove",
    "equation",
    "logic",
    "puzzle",
    "résou",
    "résol",
    "calcule",
    "intérêt",
    "équation",
    "dépôt",
  ],
  analysis: [
    "analyze",
    "compare",
    "evaluate",
    "strategy",
    "tradeoff",
    "recommend",
    "analys",
    "comparez",
    "évalu",
    "recommand",
    "stratégie",
  ],
  extraction: [
    "extract",
    "parse",
    "fields",
    "schema",
    "classify",
    "extrai",
    "extray",
    "champs",
    "schéma",
  ],
  writing: [
    "write",
    "draft",
    "email",
    "essay",
    "rewrite",
    "écri",
    "rédig",
    "courriel",
    "essai",
  ],
  classification: [
    "classify",
    "label",
    "category",
    "sentiment",
    "classer",
    "classez",
    "catégorie",
    "étiquette",
  ],
  factual: [
    "what is",
    "when",
    "according",
    "document",
    "source",
    "selon",
    "quand",
    "où",
  ],
  general: [],
};

export function detectTaskKind(task: string): TaskKind {
  const text = task.toLowerCase();
  let best: TaskKind = "general";
  let bestScore = 0;
  (Object.keys(KIND_HINTS) as TaskKind[]).forEach((kind) => {
    const score = KIND_HINTS[kind].reduce(
      (sum, hint) => sum + (text.includes(hint.toLowerCase()) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      best = kind;
      bestScore = score;
    }
  });
  return best;
}

export function recommendTechniques(spec: PromptSpec): TechniqueId[] {
  const kind = detectTaskKind(spec.task);
  const recommended = new Set<TechniqueId>(["role", "constraints", "structured"]);

  if (kind === "reasoning") {
    recommended.add("cot");
    recommended.add("selfConsistency");
  }
  if (kind === "analysis") {
    recommended.add("cot");
    recommended.add("tot");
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
    recommended.add("tot");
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
