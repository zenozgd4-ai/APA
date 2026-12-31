import { defaultConstraints } from "./techniques";
import type { Locale, PromptSpec, TechniqueId } from "./types";

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `id_${Math.random().toString(36).slice(2, 10)}`;
}

export function emptySpec(locale: Locale = "en"): PromptSpec {
  return {
    locale,
    task: "",
    role: "",
    techniques: ["role", "constraints", "structured"],
    examples: [],
    documents: [],
    constraints: defaultConstraints(locale),
    outputFormat: "markdown",
    jsonSchema: defaultJsonSchema(locale),
    totBranches: 3,
    consistencyRuns: 5,
  };
}

export function defaultJsonSchema(locale: Locale): string {
  if (locale === "fr") {
    return `{
  "reponse": "texte",
  "confiance": "haute | moyenne | basse",
  "preuves": ["texte"],
  "inconnues": ["texte"]
}`;
  }
  return `{
  "answer": "string",
  "confidence": "high | medium | low",
  "evidence": ["string"],
  "unknowns": ["string"]
}`;
}

export function hasTechnique(spec: PromptSpec, id: TechniqueId): boolean {
  return spec.techniques.includes(id);
}

export function toggleTechnique(
  spec: PromptSpec,
  id: TechniqueId,
  enabled: boolean,
): PromptSpec {
  const set = new Set(spec.techniques);
  if (enabled) set.add(id);
  else set.delete(id);
  return { ...spec, techniques: Array.from(set) };
}

export function cloneSpec(spec: PromptSpec): PromptSpec {
  return {
    ...spec,
    details: spec.details && { ...spec.details },
    cases: spec.cases?.map((item) => ({ ...item, values: { ...item.values } })),
    techniques: [...spec.techniques],
    examples: spec.examples.map((example) => ({ ...example })),
    documents: spec.documents.map((doc) => ({ ...doc })),
    constraints: [...spec.constraints],
  };
}
