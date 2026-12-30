import { engineRoles, translateCriterion } from "./optimize";
import { SAMPLE_TASKS, localizeSampleSpec } from "./samples";
import { defaultJsonSchema } from "./spec";
import { RETIRED_RULES, defaultConstraints } from "./techniques";
import type { Locale, PromptSpec } from "./types";

type Wording = Record<Locale, string>;

const ROLES: Wording[] = [
  ...engineRoles(),
  ...SAMPLE_TASKS.map((sample) => ({ en: sample.spec("en").role, fr: sample.spec("fr").role })),
];

const RULES: Wording[] = [
  ...defaultConstraints("en").map((en, index) => ({ en, fr: defaultConstraints("fr")[index] })),
  RETIRED_RULES,
];

const SCHEMAS: Wording[] = [{ en: defaultJsonSchema("en"), fr: defaultJsonSchema("fr") }];

function translate(text: string, wordings: Wording[], locale: Locale): string {
  const own = text.trim();
  const known = wordings.find((wording) => wording.en === own || wording.fr === own);
  return known ? known[locale] : text;
}

/** Puts the engine's own wording in the chosen language, and leaves the user's words alone. */
export function localizeSpec(spec: PromptSpec, locale: Locale): PromptSpec {
  const sample = spec.locale === locale ? null : localizeSampleSpec(spec, locale);
  if (sample) return sample;
  return {
    ...spec,
    locale,
    task: translateCriterion(spec.task, locale),
    role: translate(spec.role, ROLES, locale),
    constraints: spec.constraints.map((rule) => translate(rule, RULES, locale)),
    jsonSchema: translate(spec.jsonSchema, SCHEMAS, locale),
  };
}
