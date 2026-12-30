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
    paint: "#d4533a",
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

/** Order of the parts on the shaft: the same order the sections take in the prompt. */
export const SHAFT_ORDER: PartId[] = [
  "role",
  "meta",
  "task",
  "rag",
  "fewShot",
  "cot",
  "tot",
  "selfConsistency",
  "chaining",
  "constraints",
  "structured",
];
