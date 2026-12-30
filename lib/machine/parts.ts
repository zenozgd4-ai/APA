import { TECHNIQUE_PAINT, type PartId } from "@/lib/engine/accents";
import type { PromptSpec } from "@/lib/engine/types";
import {
  INK,
  STEEL,
  circle,
  drawBall,
  drawSolid,
  facePolygon,
  lobes,
  mix,
  plate,
  polygon,
  sprocket,
  type Placement,
  type Solid,
} from "./draw";

export const SHEET = "#f4f8f2";
export const ENAMEL = "#cfddd0";
export const ALARM = "#a93723";
const TASK_PAINT = "#4d6f65";

type Part = {
  solids: Solid[];
  /** Front face of the part along the shaft. */
  front: number;
  marks?: (
    ctx: CanvasRenderingContext2D,
    place: Placement,
    tint: (paint: string) => string,
    line: string,
  ) => void;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value) || min));
}

/**
 * The shape of a part follows its settings: a tree has as many lobes as
 * branches, a bearing as many balls as attempts, a guard as many bolts as rules.
 */
function buildPart(id: PartId, spec: PromptSpec): Part {
  switch (id) {
    case "task":
      return {
        solids: [
          { outline: circle(62), x0: -26, x1: 22 },
          { outline: circle(34), x0: 22, x1: 32, paint: mix(TASK_PAINT, "#ffffff", 0.35) },
        ],
        front: 32,
      };
    case "role":
      return {
        solids: [
          { outline: circle(54), x0: -12, x1: 2 },
          { outline: polygon(6, 28), x0: 2, x1: 18 },
        ],
        front: 18,
      };
    case "meta":
      return {
        solids: [{ outline: circle(52), x0: -11, x1: 11 }],
        front: 11,
        marks: (ctx, place, tint, line) => {
          facePolygon(ctx, place, circle(39), 11, tint(SHEET), line);
          facePolygon(ctx, place, circle(23), 11, tint(mix(TECHNIQUE_PAINT.meta, "#ffffff", 0.45)), line);
        },
      };
    case "rag": {
      const sheets = clamp(spec.documents.length, 1, 4) + 1;
      return {
        solids: Array.from({ length: sheets }, (_, index) => ({
          outline: plate(98, 74, 9),
          x0: -20 + index * 11,
          x1: -15 + index * 11,
        })),
        front: -15 + (sheets - 1) * 11,
      };
    }
    case "fewShot": {
      const cams = clamp(spec.examples.length, 1, 4) + 1;
      return {
        solids: Array.from({ length: cams }, (_, index) => ({
          outline: lobes(2, 27, 54),
          x0: -20 + index * 13,
          x1: -12 + index * 13,
        })),
        front: -12 + (cams - 1) * 13,
      };
    }
    case "cot":
      return {
        solids: [56, 44, 32, 20].map((radius, index) => ({
          outline: circle(radius),
          x0: -22 + index * 12,
          x1: -10 + index * 12,
        })),
        front: 26,
      };
    case "tot":
      return {
        solids: [
          { outline: lobes(clamp(spec.totBranches, 2, 5), 25, 57), x0: -12, x1: 9 },
          { outline: circle(17), x0: 9, x1: 17 },
        ],
        front: 17,
      };
    case "selfConsistency": {
      const balls = clamp(spec.consistencyRuns, 3, 9);
      return {
        solids: [{ outline: circle(54), x0: -13, x1: 11 }],
        front: 11,
        marks: (ctx, place, tint, line) => {
          facePolygon(ctx, place, circle(42), 11, tint(mix(TECHNIQUE_PAINT.selfConsistency, INK, 0.62)), line);
          facePolygon(ctx, place, circle(20), 11, tint(TECHNIQUE_PAINT.selfConsistency), line);
          for (let index = 0; index < balls; index += 1) {
            const a = (index / balls) * Math.PI * 2;
            drawBall(ctx, place, [Math.cos(a) * 31, Math.sin(a) * 31], 11, 8, tint(STEEL), line);
          }
        },
      };
    }
    case "chaining":
      return {
        solids: [
          { outline: sprocket(13, 45, 57), x0: -8, x1: 6 },
          { outline: circle(24), x0: 6, x1: 15 },
        ],
        front: 15,
      };
    case "constraints": {
      const bolts = clamp(spec.constraints.filter((rule) => rule.trim()).length, 1, 8);
      return {
        solids: [{ outline: polygon(8, 57, Math.PI / 8), x0: -11, x1: 9 }],
        front: 9,
        marks: (ctx, place, tint, line) => {
          for (let index = 0; index < bolts; index += 1) {
            const a = (index / bolts) * Math.PI * 2;
            facePolygon(
              ctx,
              place,
              circle(6, 16, [Math.cos(a) * 40, Math.sin(a) * 40]),
              9,
              tint(SHEET),
              line,
            );
          }
        },
      };
    }
    case "structured":
      return {
        solids: [{ outline: plate(92, 92, 6), x0: -10, x1: 10 }],
        front: 10,
        marks: (ctx, place, tint, line) => {
          for (const window of formatWindows(spec.outputFormat)) {
            facePolygon(ctx, place, window, 10, tint(SHEET), line);
          }
        },
      };
  }
}

/** Openings cut in the output die: rows for a list, cells for a table, and so on. */
function formatWindows(format: PromptSpec["outputFormat"]) {
  switch (format) {
    case "table":
      return [28, 0, -28].flatMap((y) => [28, 0, -28].map((z) => plate(18, 18, 2, [y, z])));
    case "list":
      return [30, 10, -10, -30].map((y) => plate(9, 70, 2, [y, 0]));
    case "json":
      return [30, -30].map((z) => plate(70, 14, 5, [0, z]));
    case "markdown":
      return [plate(17, 70, 2, [27, 0]), plate(8, 70, 2, [6, 0]), plate(8, 70, 2, [-11, 0]), plate(8, 44, 2, [-28, 13])];
    default:
      return [];
  }
}

export function partPaint(id: PartId): string {
  return id === "task" ? TASK_PAINT : TECHNIQUE_PAINT[id];
}

export function partFront(id: PartId, spec: PromptSpec): number {
  return buildPart(id, spec).front;
}

/**
 * Draws a part. `paint` runs from 0 (bare metal) to 1 (enamelled). `alarm` turns
 * the outline red, for a part that is fitted but has nothing inside.
 */
export function drawPart(
  ctx: CanvasRenderingContext2D,
  id: PartId,
  spec: PromptSpec,
  place: Placement,
  paint: number,
  alarm = 0,
) {
  const part = buildPart(id, spec);
  const base = partPaint(id);
  const tint = (color: string) => mix(mix(ENAMEL, SHEET, alarm), color, paint);
  const line = mix(mix("#6d877d", INK, paint), ALARM, alarm);
  for (const solid of part.solids) {
    drawSolid(ctx, solid, place, tint(solid.paint ?? base), line);
  }
  part.marks?.(ctx, place, tint, line);
  facePolygon(ctx, place, circle(9, 24), part.front, tint(INK), line);
}
