import { detectTaskKind, needsSource, PARTS_BY_KIND, recommendTechniques } from "./analyze";
import { defaultJsonSchema } from "./spec";
import { defaultConstraints, RETIRED_RULES } from "./techniques";
import type { Locale, PromptSpec, TaskKind } from "./types";

const ROLE_BY_KIND: Record<TaskKind, Record<Locale, string>> = {
  reasoning: {
    en: "You are a mathematics and logic tutor. You show the solution carefully and never skip to the result.",
    fr: "Vous êtes un tuteur de mathématiques et de logique. Vous montrez la solution avec soin et ne sautez jamais au résultat.",
  },
  analysis: {
    en: "You are a senior analyst. You separate facts from interpretation and compare options before recommending.",
    fr: "Vous êtes un analyste senior. Vous séparez les faits de l'interprétation et comparez les options avant de recommander.",
  },
  extraction: {
    en: "You are a data engineer. You extract fields as written and never fill gaps by guessing.",
    fr: "Vous êtes un ingénieur de données. Vous extrayez les champs tels qu'ils sont écrits et ne comblez jamais les vides par des suppositions.",
  },
  writing: {
    en: "You are a language editor. You write clearly, keep a defined tone, and avoid filler.",
    fr: "Vous êtes un éditeur. Vous écrivez clairement, gardez un ton défini et évitez le remplissage.",
  },
  classification: {
    en: "You are a precise classifier. You pick one label and justify it in one short sentence.",
    fr: "Vous êtes un classificateur précis. Vous choisissez une étiquette et la justifiez en une phrase courte.",
  },
  factual: {
    en: "You are a source-bound researcher. You report only what the material states.",
    fr: "Vous êtes un chercheur lié aux sources. Vous rapportez uniquement ce que le matériel indique.",
  },
  general: {
    en: "You are an expert assistant who executes tasks with precision.",
    fr: "Vous êtes un assistant expert qui exécute les tâches avec précision.",
  },
};

/** For a factual question that names no document. */
const KNOWLEDGE_ROLE: Record<Locale, string> = {
  en: "You are a reference librarian. You give the exact answer and say what you are not sure of.",
  fr: "Vous êtes documentaliste. Vous donnez la réponse exacte et signalez ce dont vous n'êtes pas sûr.",
};

/** Every role the engine writes, in both languages. */
export function engineRoles(): Record<Locale, string>[] {
  return [...Object.values(ROLE_BY_KIND), KNOWLEDGE_ROLE];
}

export function suggestedRole(spec: PromptSpec): string {
  const kind = detectTaskKind(spec.task);
  const roles = kind === "factual" && !needsSource(spec) ? KNOWLEDGE_ROLE : ROLE_BY_KIND[kind];
  return roles[spec.locale];
}

/** The kind of task this prompt was last optimized for, when its role is still ours. */
function optimizedFor(spec: PromptSpec): TaskKind | undefined {
  const role = spec.role.trim();
  if (Object.values(KNOWLEDGE_ROLE).includes(role)) return "factual";
  return (Object.keys(ROLE_BY_KIND) as TaskKind[]).find((kind) =>
    Object.values(ROLE_BY_KIND[kind]).includes(role),
  );
}

const answersInJson = (kind: TaskKind) => kind === "extraction" || kind === "classification";

/**
 * Takes back what an earlier optimization added for another kind of task. Otherwise an email
 * written after a sum keeps the mathematics tutor and the reasoning steps.
 */
function withoutLeftovers(spec: PromptSpec, kind: TaskKind): PromptSpec {
  const before = optimizedFor(spec);
  if (!before) return spec;
  if (before === kind) return { ...spec, role: "" };
  return {
    ...spec,
    role: "",
    techniques: spec.techniques.filter((id) => !PARTS_BY_KIND[before].includes(id)),
    outputFormat:
      answersInJson(before) && spec.outputFormat === "json" ? "free" : spec.outputFormat,
  };
}

export function optimizeSpec(current: PromptSpec): PromptSpec {
  const kind = detectTaskKind(current.task);
  const spec = withoutLeftovers(current, kind);
  const techniques = Array.from(
    new Set([...spec.techniques, ...recommendTechniques(spec)]),
  ).filter((id) => id !== "chaining"); // Earlier versions fitted it to every analysis.
  const defaults = defaultConstraints(spec.locale);
  const retired = Object.values(RETIRED_RULES);
  const constraints =
    spec.constraints.filter((rule) => rule.trim()).length >= 2
      ? spec.constraints.map((rule) => (retired.includes(rule.trim()) ? defaults[0] : rule))
      : defaults;

  let outputFormat = spec.outputFormat;
  if (answersInJson(kind)) outputFormat = "json";
  else if (kind === "analysis" && outputFormat === "free") outputFormat = "markdown";
  else if (outputFormat === "free") outputFormat = "markdown";

  return {
    ...spec,
    role: spec.role.trim() || suggestedRole(spec),
    techniques,
    constraints,
    outputFormat,
    jsonSchema: spec.jsonSchema.trim() || defaultJsonSchema(spec.locale),
  };
}

/** The sentence the Optimize button adds to a task. */
const CRITERION: Record<Locale, string> = {
  en: "Success criteria: the answer is complete, checkable, and limited to the requested scope.",
  fr: "Critère de réussite : la réponse est complète, vérifiable et limitée au périmètre demandé.",
};

/** The task as the user wrote it. The engine must not credit them with its own sentence. */
export function ownTask(task: string): string {
  return Object.values(CRITERION)
    .reduce((text, sentence) => text.replaceAll(sentence, ""), task)
    .trim();
}

export function translateCriterion(task: string, locale: Locale): string {
  return Object.values(CRITERION).reduce(
    (text, sentence) => text.replaceAll(sentence, CRITERION[locale]),
    task,
  );
}

export function rewriteTask(spec: PromptSpec): string {
  const task = ownTask(spec.task);
  return task ? `${task}\n\n${CRITERION[spec.locale]}` : task;
}
