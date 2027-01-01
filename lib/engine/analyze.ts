import { asksForCode, detectTaskKind, namesSource, reworksText } from "./detect";
import { askedForm, askedLimits, hasStrictFormat } from "./request";
import { ownRole } from "./role";
import { hasPassage } from "./sources";
import { TECHNIQUES } from "./techniques";
import type { Locale, PromptSpec, TaskKind, TechniqueId } from "./types";

export { detectTaskKind };

/** The parts each kind of task calls for, on top of the three every prompt gets. */
export const PARTS_BY_KIND: Record<TaskKind, TechniqueId[]> = {
  reasoning: ["cot"],
  analysis: ["cot"],
  // Examples are fitted only when the user actually gave some (see
  // recommendTechniques): an empty examples part writes nothing, yet it
  // used to cost score and leave a repair pending on extraction,
  // classification and writing tasks.
  extraction: [],
  classification: [],
  writing: ["meta"],
  factual: ["rag"],
  general: [],
};

/** General knowledge needs no source: asking for one made models refuse to answer. */
export function needsSource(spec: PromptSpec): boolean {
  return attachedSources(spec) || namesSource(spec.task);
}

/** A list of sites counts only while its part is fitted: once taken off, nothing is missing. */
function attachedSources(spec: PromptSpec): boolean {
  return spec.documents.some(
    (doc) =>
      hasPassage(doc.body) || (spec.techniques.includes("rag") && doc.body.trim().length > 0),
  );
}

/** The light prompt was only measured on short requests. */
const SHORT_REQUEST = 60;
const OPEN_KINDS: TaskKind[] = ["general", "analysis", "writing"];

/**
 * A short, open request with nothing attached and no set form. A model asked directly already
 * answers these well: a role, headings and strict rules made its answers narrower. Two or three
 * sentences after the request do better.
 */
export function plainRequest(spec: PromptSpec): boolean {
  const task = spec.task.trim();
  const kind = detectTaskKind(task);
  return (
    task !== "" &&
    OPEN_KINDS.includes(kind) &&
    task.split(/\s+/).length <= SHORT_REQUEST &&
    !namesSource(task) &&
    !spec.documents.some((doc) => doc.body.trim()) &&
    !ownRole(spec.role) &&
    !spec.techniques.some((id) => id === "tot" || id === "selfConsistency") &&
    !asksForCode(task) &&
    !reworksText(task) &&
    askedForm(task) === null &&
    askedLimits(task, kind).length === 0 &&
    !hasStrictFormat([task, ...Object.values(spec.details ?? {})]) &&
    !spec.examples.some((example) => example.input.trim() && example.output.trim())
  );
}

/**
 * Several paths and repeated attempts are never advised on their own: they made answers about
 * twice as long, and no better. Chaining tells the model to do one step only, so it belongs to the
 * Chains page, which adds it to each step. All three stay available by hand.
 */
export function recommendTechniques(spec: PromptSpec, light = true): TechniqueId[] {
  if (light && plainRequest(spec)) return ["constraints", "structured"];
  const kind = detectTaskKind(spec.task);
  const recommended = new Set<TechniqueId>([
    "role",
    "constraints",
    "structured",
    ...PARTS_BY_KIND[kind],
  ]);

  if (attachedSources(spec)) recommended.add("rag");
  else if (!needsSource(spec)) recommended.delete("rag");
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
