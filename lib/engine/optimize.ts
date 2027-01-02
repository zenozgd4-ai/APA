import { detectTaskKind, needsSource, PARTS_BY_KIND, plainRequest, recommendTechniques } from "./analyze";
import { hasField } from "./fields";
import { placeFor, sortsNoText } from "./jobs";
import { KNOWLEDGE_ROLE, RETIRED_ROLES, ROLE_BY_KIND } from "./role";
import { askedFields, askedForm, fieldNamesFrom, fieldsSchema, isFieldsSchema } from "./request";
import { engineRules, isLight, rulesFor } from "./rules";
import { defaultJsonSchema } from "./spec";
import type { Locale, OutputFormat, PromptSpec, TaskKind, TechniqueId } from "./types";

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
    [ROLE_BY_KIND[kind], ...(RETIRED_ROLES[kind] ?? [])].some((wording) =>
      Object.values(wording).includes(role),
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

/** A light prompt leaves out the role, and what an earlier optimization of the same kind added. */
function lightened(spec: PromptSpec, before: TaskKind | undefined): TechniqueId[] {
  const added: TechniqueId[] = before ? PARTS_BY_KIND[before] : [];
  return spec.techniques.filter((id) =>
    id === "role" ? spec.role.trim() !== "" : !added.includes(id),
  );
}

/** Chains and the lab need every part: each step, or each version, is built from them. */
export function withAllParts(spec: PromptSpec): PromptSpec {
  return isLight(spec) ? optimizeSpec(spec, false) : spec;
}

export function optimizeSpec(current: PromptSpec, light = true): PromptSpec {
  const kind = detectTaskKind(current.task);
  const spec = withoutLeftovers(current, kind);
  const plain = light && plainRequest({ ...spec, task: ownTask(spec.task) });
  const fitted = plain ? lightened(spec, optimizedFor(current)) : spec.techniques;
  const techniques = Array.from(
    new Set([...fitted, ...recommendTechniques(spec, light)]),
  ).filter(
    (id) =>
      id !== "chaining" && // Earlier versions fitted it to every analysis.
      // An examples part with no complete example writes nothing: take it
      // off instead of leaving a pending repair (older drafts carry it).
      (id !== "fewShot" ||
        spec.examples.some((example) => example.input.trim() && example.output.trim())),
  );
  const written = engineRules().flatMap((rule) => Object.values(rule));
  const own = spec.constraints.filter((rule) => rule.trim() && !written.includes(rule.trim()));
  const constraints = [...own, ...rulesFor({ ...spec, task: ownTask(spec.task) }, light)];

  return {
    ...spec,
    role: spec.role.trim() || (plain ? "" : suggestedRole(spec)),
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
  // Field names supplied as a detail win, then those named in the task:
  // either way they are kept as written, not replaced by a general schema.
  const supplied = spec.details?.fields ? fieldNamesFrom(spec.details.fields) : [];
  const fields = supplied.length > 0 ? supplied : askedFields(ownTask(spec.task));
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
  const task = ownTask(spec.task);
  // An order to sort, with nothing to sort: the place of the text is part of the prompt.
  const lacksText =
    sortsNoText(task) && !hasField(task) && !spec.documents.some((doc) => doc.body.trim());
  return lacksText ? `${task}\n\n${placeFor(task, spec.locale)}` : task;
}
