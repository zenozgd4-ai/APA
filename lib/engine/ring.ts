import { assembleSections } from "./assemble";
import { detailLines, questionsFor } from "./questions";
import { sentAsWritten } from "./rules";
import type { Locale, PromptScore, PromptSpec, Repair, TechniqueId } from "./types";

/** The seven pieces of the prompt ring: the task in the middle, six around it. */
export type RingPartId =
  | "task"
  | "role"
  | "context"
  | "examples"
  | "method"
  | "rules"
  | "format";

export type RingPart = {
  id: RingPartId;
  name: Record<Locale, string>;
  /** The techniques this piece stands for. The task stands for itself. */
  techniques: TechniqueId[];
};

/** Clockwise from the top: Role first, then around. */
export const RING_PARTS: RingPart[] = [
  { id: "task", name: { en: "Task", fr: "Tâche" }, techniques: [] },
  { id: "role", name: { en: "Role", fr: "Rôle" }, techniques: ["role"] },
  { id: "context", name: { en: "Context", fr: "Contexte" }, techniques: ["rag"] },
  { id: "examples", name: { en: "Examples", fr: "Exemples" }, techniques: ["fewShot"] },
  {
    id: "method",
    name: { en: "Method", fr: "Méthode" },
    techniques: ["cot", "tot", "selfConsistency", "chaining", "meta"],
  },
  { id: "rules", name: { en: "Rules", fr: "Règles" }, techniques: ["constraints"] },
  { id: "format", name: { en: "Format", fr: "Format" }, techniques: ["structured"] },
];

export const RING_ORDER: RingPartId[] = RING_PARTS.map((part) => part.id);

/** The piece a technique belongs to. */
export function ringPartOf(technique: TechniqueId): RingPartId {
  const part = RING_PARTS.find((candidate) => candidate.techniques.includes(technique));
  if (!part) throw new Error(`No ring piece for ${technique}`);
  return part.id;
}

export type RingState = "fault" | "fitted" | "neutral";

export type RingPiece = {
  state: RingState;
  /** The repair a press on a faulty piece runs. */
  repair?: Repair;
};

/**
 * Which piece a repair points at, or null when it is a small improvement that
 * stays in the repair list without turning a piece red.
 */
function repairPiece(spec: PromptSpec, repair: Repair): RingPartId | null {
  const { id } = repair;
  if (id === "task") return "task";
  if (id === "role:clash") return "role";
  if (id.startsWith("part:")) {
    const technique = id.slice("part:".length) as TechniqueId;
    return RING_PARTS.some((part) => part.techniques.includes(technique))
      ? ringPartOf(technique)
      : null;
  }
  if (id === "passage") return "context";
  if (id === "rule:unknown" || id === "rule:invention" || id === "rule:strict-format" || id === "rule:contradiction") return "rules";
  if (id === "whole") return "method";
  if (id === "detail") {
    return questionsFor(spec.task).length > 0 && detailLines(spec).length === 0
      ? "context"
      : null;
  }
  return null;
}

/**
 * The state of every piece. A fault comes first, then a piece whose text really
 * goes into the prompt, then a neutral piece: not needed for this request, and
 * never in the way of the ring closing.
 */
export function ringStates(
  spec: PromptSpec,
  score: PromptScore,
): Record<RingPartId, RingPiece> {
  const sections = assembleSections(spec);
  const written = new Set(sections.flatMap((section) => section.parts));
  const asWritten = sentAsWritten(spec);

  const pieces = {} as Record<RingPartId, RingPiece>;
  for (const part of RING_PARTS) {
    let fitted: boolean;
    if (part.id === "task") {
      fitted = spec.task.trim().length > 0;
    } else if (part.id === "context") {
      // The answers to the small questions ride in a section marked "task".
      fitted = written.has("rag") || detailLines(spec).length > 0;
    } else if (asWritten && (part.id === "rules" || part.id === "format")) {
      // Sent as written: neither piece writes anything yet.
      fitted = false;
    } else {
      fitted = part.techniques.some((technique) => written.has(technique));
    }
    pieces[part.id] = { state: fitted ? "fitted" : "neutral" };
  }

  for (const repair of score.repairs) {
    const id = repairPiece(spec, repair);
    if (id && pieces[id].state !== "fault") {
      pieces[id] = { state: "fault", repair };
    }
  }
  return pieces;
}

/** The ring is closed when no piece is faulty. Neutral pieces never block it. */
export function ringClosed(pieces: Record<RingPartId, RingPiece>): boolean {
  return RING_ORDER.every((id) => pieces[id].state !== "fault");
}
