import type { PromptSpec, TestCase } from "./types";

/**
 * "Sort this message: {{message}}": the place of a text that changes each time. The prompt is
 * written once, saved, and filled again for every new text.
 */
const FIELD = /\{\{\s*([^{}\n]{1,40}?)\s*\}\}/g;
/** More would make a form nobody fills. Those written by hand all count. */
export const MAX_FIELDS = 6;
export const MAX_CASES = 5;
/** Enough for a long letter. A whole document goes in the sources. */
export const MAX_VALUE = 20_000;
/** Beyond this, a value is a text of its own: marks show where it starts and ends. */
const SHORT_VALUE = 200;

/** "Label: Refund", the last line asked of a model that sorts. */
const LABEL_LINE = /^[*_\s>-]*(?:étiquette|label)[*_\s]*:[*_\s]*(\S.*)$/gimu;

export function hasField(text: string): boolean {
  return text.search(FIELD) !== -1;
}

export function placeNames(text: string): string[] {
  return [...new Set([...text.matchAll(FIELD)].map((match) => match[1]))];
}

/** The names of the places left to fill, in the order they are met. */
export function fieldNames(spec: PromptSpec): string[] {
  return placeNames([spec.task, spec.role, ...spec.constraints].join("\n"));
}

/** A place can be called "constructor": only the values that were given count. */
function valueOf(values: Record<string, string> | undefined, name: string): string {
  return values && Object.hasOwn(values, name) ? values[name].trim() : "";
}

/**
 * A place alone on its line holds a text of its own. The marks are part of the prompt, so that
 * they are there too when it is copied and filled somewhere else.
 */
export function markPlaces(text: string): string {
  return text.replace(/^[ \t]*\{\{\s*([^{}\n]{1,40}?)\s*\}\}[ \t]*$/gm, (place, name: string) => {
    const tag = tagOf(name);
    return `<${tag}>\n${place.trim()}\n</${tag}>`;
  });
}

/** Puts the values in their places. A place without a value stays as it is. */
export function fillFields(text: string, values: Record<string, string> | undefined): string {
  if (!values) return text;
  return text.replace(FIELD, (place, name: string, at: number) => {
    const value = valueOf(values, name);
    if (!value) return place;
    if (text.slice(0, at).endsWith(`<${tagOf(name)}>\n`)) return value;
    if (!value.includes("\n") && value.length <= SHORT_VALUE) return value;
    return `\n<${tagOf(name)}>\n${value}\n</${tagOf(name)}>`;
  });
}

/** The task as it is sent: the site also reads the links of the values. */
export function filledSpec(
  spec: PromptSpec,
  values: Record<string, string> | undefined,
): PromptSpec {
  return { ...spec, task: fillFields(spec.task, values) };
}

function tagOf(name: string): string {
  const plain = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "");
  return plain || "text";
}

/** The first place that still has no value, or undefined when all are filled. */
export function emptyField(spec: PromptSpec, values: TestCase["values"] | undefined) {
  return fieldNames(spec).find((name) => !valueOf(values, name));
}

/** The pages with a box for each place. */
export type FieldPage = "studio" | "chains" | "lab";

/**
 * The id of the input that holds a value. The page is part of it: a page that was left stays in
 * the document, hidden, and two boxes with one id would leave one of them without its name.
 */
export function fieldId(page: FieldPage, name: string, index = 0): string {
  return `${page}-value-${index}-${tagOf(name)}`;
}

/** The first case is also the one the studio uses. */
export function firstValues(spec: PromptSpec): Record<string, string> | undefined {
  return spec.cases?.[0]?.values;
}

export function withValue(spec: PromptSpec, index: number, name: string, value: string): PromptSpec {
  const cases = casesOf(spec).map((item, at) =>
    at === index ? { ...item, values: { ...item.values, [name]: value } } : item,
  );
  return { ...spec, cases };
}

export function casesOf(spec: PromptSpec): TestCase[] {
  return spec.cases && spec.cases.length > 0 ? spec.cases : [{ values: {}, expected: "" }];
}

function comparable(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[*_`"'’«»]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Whether an answer holds what was expected, whatever the capitals, accents, and spaces. */
export function holdsExpected(answer: string, expected: string): boolean {
  const wanted = comparable(expected);
  if (!wanted) return false;
  // The sentence before the label can name the other labels too.
  const label = [...answer.matchAll(LABEL_LINE)].at(-1)?.[1];
  const text = comparable(label ?? answer);
  for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, at + 1)) {
    // "42" is not in "142", nor "urgent" in "urgently".
    const before = text[at - 1] ?? " ";
    const after = text[at + wanted.length] ?? " ";
    if (!joins(before, wanted[0]) && !joins(wanted.at(-1) ?? " ", after)) return true;
  }
  return false;
}

function joins(left: string, right: string): boolean {
  return /[\p{L}\p{N}]/u.test(left) && /[\p{L}\p{N}]/u.test(right);
}
