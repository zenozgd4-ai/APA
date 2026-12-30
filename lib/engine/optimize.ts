import { detectTaskKind, needsSource, PARTS_BY_KIND, recommendTechniques } from "./analyze";
import { askedFields, askedForm, fieldsSchema, isFieldsSchema } from "./request";
import { engineRules, rulesFor } from "./rules";
import { defaultJsonSchema } from "./spec";
import type { Locale, OutputFormat, PromptSpec, TaskKind } from "./types";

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
    en: "You are a careful sorter. You read each item to the end and give it the one label that fits it best.",
    fr: "Vous triez avec soin. Vous lisez chaque élément jusqu'au bout et lui donnez la seule étiquette qui lui convient le mieux.",
  },
  factual: {
    en: "You are a source-bound researcher. You report only what the material states.",
    fr: "Vous êtes un chercheur lié aux sources. Vous rapportez uniquement ce que le matériel indique.",
  },
  general: {
    en: "You know this subject well. You give a concrete answer that can be used as it is.",
    fr: "Vous connaissez bien ce sujet. Vous donnez une réponse concrète, utilisable telle quelle.",
  },
};

/** Roles written by earlier versions, still found in saved drafts. */
const RETIRED_ROLES: Partial<Record<TaskKind, Record<Locale, string>>> = {
  classification: {
    en: "You are a precise classifier. You pick one label and justify it in one short sentence.",
    fr: "Vous êtes un classificateur précis. Vous choisissez une étiquette et la justifiez en une phrase courte.",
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
  return [...Object.values(ROLE_BY_KIND), KNOWLEDGE_ROLE, ...Object.values(RETIRED_ROLES)];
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
    [ROLE_BY_KIND[kind], RETIRED_ROLES[kind]].some(
      (wording) => wording && Object.values(wording).includes(role),
    ),
  );
}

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
      ["extraction", "classification"].includes(before) && spec.outputFormat === "json"
        ? "free"
        : spec.outputFormat,
  };
}

export function optimizeSpec(current: PromptSpec): PromptSpec {
  const kind = detectTaskKind(current.task);
  const spec = withoutLeftovers(current, kind);
  const techniques = Array.from(
    new Set([...spec.techniques, ...recommendTechniques(spec)]),
  ).filter((id) => id !== "chaining"); // Earlier versions fitted it to every analysis.
  const written = engineRules().flatMap((rule) => Object.values(rule));
  const own = spec.constraints.filter((rule) => rule.trim() && !written.includes(rule.trim()));
  const constraints = [...own, ...rulesFor({ ...spec, task: ownTask(spec.task) })];

  return {
    ...spec,
    role: spec.role.trim() || suggestedRole(spec),
    techniques,
    constraints,
    outputFormat: fittingFormat(spec),
    jsonSchema: fittingSchema(spec),
  };
}

/** The shape the task asks for comes first, then the one the user chose. */
export function fittingFormat(spec: PromptSpec): OutputFormat {
  const asked = askedForm(ownTask(spec.task));
  if (asked === "json" || asked === "table") return asked;
  return spec.outputFormat === "free" ? "markdown" : spec.outputFormat;
}

/** A general schema would hide the fields the task names. One written by the user stays. */
export function fittingSchema(spec: PromptSpec): string {
  const written = spec.jsonSchema.trim();
  const general = [defaultJsonSchema("en"), defaultJsonSchema("fr")];
  if (written && !general.includes(written) && !isFieldsSchema(written)) return written;
  const fields = askedFields(ownTask(spec.task));
  return fields.length > 0 ? fieldsSchema(fields, spec.locale) : defaultJsonSchema(spec.locale);
}

/** The sentence earlier versions added to a task: it asked for nothing in particular. */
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
  return ownTask(spec.task);
}
