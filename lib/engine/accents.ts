import type { RingPartId } from "./ring";
import type { Locale, TechniqueId } from "./types";

export type FamilyId = "framing" | "evidence" | "reasoning" | "limits";

export type Family = {
  id: FamilyId;
  paint: string;
  name: Record<Locale, string>;
  techniques: TechniqueId[];
};

/** Every technique belongs to one family, and a family shares one enamel colour. */
export const FAMILIES: Family[] = [
  {
    id: "framing",
    paint: "#3d7fb0",
    name: { en: "Framing", fr: "Cadrage" },
    techniques: ["role", "meta", "chaining"],
  },
  {
    id: "evidence",
    paint: "#e6ab2e",
    name: { en: "Evidence", fr: "Appuis" },
    techniques: ["rag", "fewShot"],
  },
  {
    id: "reasoning",
    paint: "#7b5ea7",
    name: { en: "Reasoning", fr: "Raisonnement" },
    techniques: ["cot", "tot", "selfConsistency"],
  },
  {
    id: "limits",
    paint: "#2c9a83",
    name: { en: "Limits", fr: "Limites" },
    techniques: ["constraints", "structured"],
  },
];

export const TECHNIQUE_PAINT = Object.fromEntries(
  FAMILIES.flatMap((family) => family.techniques.map((id) => [id, family.paint])),
) as Record<TechniqueId, string>;

export type PartId = TechniqueId | "task";

/** Order of the parts: the same order the sections take in the prompt. */
export const PART_ORDER: PartId[] = [
  "role",
  "meta",
  "rag",
  "task",
  "fewShot",
  "cot",
  "tot",
  "selfConsistency",
  "chaining",
  "constraints",
  "structured",
];

/** The colour a part's sections take in the assembled prompt. */
export function partPaint(id: PartId): string {
  return id === "task" ? "#4d6f65" : TECHNIQUE_PAINT[id];
}

/**
 * The colour of each ring piece, in the Studio and in the Guide alike:
 * one list, so the two pages can never drift apart.
 */
export const RING_PAINT: Record<RingPartId, string> = {
  task: partPaint("task"),
  role: TECHNIQUE_PAINT.role,
  context: TECHNIQUE_PAINT.rag,
  examples: TECHNIQUE_PAINT.fewShot,
  method: TECHNIQUE_PAINT.cot,
  rules: TECHNIQUE_PAINT.constraints,
  format: TECHNIQUE_PAINT.structured,
};
