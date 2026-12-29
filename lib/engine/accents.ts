import type { TechniqueId } from "./types";

export const TECHNIQUE_ACCENTS: Record<TechniqueId, string> = {
  cot: "#ff4060",
  fewShot: "#8b7cff",
  role: "#3ad6c5",
  chaining: "#ffb020",
  tot: "#4da3ff",
  selfConsistency: "#ff6ad5",
  constraints: "#9dff6a",
  structured: "#f4f3f8",
  meta: "#ff8a4c",
  rag: "#6ee7ff",
};

export function accentForTechniques(ids: TechniqueId[]): string {
  const last = ids[ids.length - 1];
  return last ? TECHNIQUE_ACCENTS[last] : "#ff4060";
}
