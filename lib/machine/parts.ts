import { TECHNIQUE_PAINT, type PartId } from "@/lib/engine/accents";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { Locale, OutputFormat, PromptSpec } from "@/lib/engine/types";
import {
  COS,
  INK,
  SIN,
  STEEL,
  circle,
  drawGear,
  drawSolid,
  facePolygon,
  mix,
  sprocket,
  type Placement,
  type Point,
} from "./draw";

/*
 * The parts of one real engine, drawn as a cutaway. All sizes are in machine
 * units: u runs right along the crankshaft and v runs up from its axis. Every
 * part is drawn in the place it takes in the assembled engine, so the scene only
 * has to move parts away from that place and back.
 */

export const SHEET = "#f4f8f2";
export const ENAMEL = "#cfddd0";
export const ALARM = "#a93723";
const TASK_PAINT = "#4d6f65";

const PITCH = 60;
const BORE = 22;
const DECK = 120;
const HEAD_TOP = 164;
const CAM_AXIS = 186;
const RAIL = 233;
const PLENUM = 262;
const THROW = 22;
const ROD = 74;
/** How far the back of the engine shows past its right end. */
const SIDE = 19;
const LAY_SHAFT = -32;
const GEARBOX = 106;

type Uv = [u: number, v: number];
export type Box = [left: number, bottom: number, right: number, top: number];

/** What each technique does in the engine. */
export const ENGINE_NAME: Record<PartId, Record<Locale, string>> = {
  role: { en: "Engine block", fr: "Bloc-moteur" },
  task: { en: "Crankshaft", fr: "Vilebrequin" },
  cot: { en: "Pistons", fr: "Pistons" },
  tot: { en: "Intake manifold", fr: "Admission" },
  selfConsistency: { en: "Flywheel", fr: "Volant moteur" },
  chaining: { en: "Timing chain", fr: "Distribution" },
  fewShot: { en: "Camshaft", fr: "Arbre à cames" },
  rag: { en: "Fuel injection", fr: "Injection" },
  meta: { en: "Air filter", fr: "Filtre à air" },
  constraints: { en: "Cylinder head", fr: "Culasse" },
  structured: { en: "Gearbox", fr: "Boîte de vitesses" },
};

/** Names from the top of the engine to its output. */
export const NAME_ORDER: PartId[] = [
  "meta",
  "tot",
  "rag",
  "fewShot",
  "chaining",
  "constraints",
  "cot",
  "role",
  "task",
  "selfConsistency",
  "structured",
];

/** Short name of the technique, and the engine part it stands for. */
export function partNames(id: PartId, locale: Locale): [string, string] {
  const code = id === "task" ? (locale === "fr" ? "Tâche" : "Task") : TECHNIQUE_MAP[id].code;
  return [code, ENGINE_NAME[id][locale]];
}

export function partPaint(id: PartId): string {
  return id === "task" ? TASK_PAINT : TECHNIQUE_PAINT[id];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value) || min));
}

/** The intake has one branch per path, and each branch feeds one cylinder. */
export function cylinders(spec: PromptSpec): number {
  return clamp(spec.totBranches, 2, 5);
}

export function blockWidth(count: number): number {
  return count * PITCH + 12;
}

function center(index: number): number {
  return 6 + PITCH * (index + 0.5);
}

/** Position in the four strokes, 0 to 4π. The cylinder fires at 0. */
function stroke(index: number, count: number, crank: number): number {
  const full = Math.PI * 4;
  const angle = crank + (index * full) / count;
  return ((angle % full) + full) % full;
}

/** Height of the pin that joins a piston to its rod. */
function pinHeight(index: number, count: number, crank: number): number {
  const angle = stroke(index, count, crank);
  const reach = Math.sin(angle) * THROW;
  return Math.cos(angle) * THROW + Math.sqrt(ROD * ROD - reach * reach);
}

/** Draws in machine units with one look, wherever the part is. */
export class Pen {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    private readonly x: number,
    private readonly y: number,
    readonly scale: number,
    readonly tint: (color: string) => string,
    readonly line: string,
    readonly weight: number,
  ) {}

  /** Same place, with a finer outline for detail that should stay quiet. */
  lighter(): Pen {
    const line = mix(this.line, ENAMEL, 0.35);
    return new Pen(this.ctx, this.x, this.y, this.scale, this.tint, line, this.weight * 0.7);
  }

  to(u: number, v: number): [number, number] {
    return [this.x + u * this.scale, this.y - v * this.scale];
  }

  private place(v: number, angle: number): Placement {
    const [x, y] = this.to(0, v);
    return { x, y, scale: this.scale, angle, weight: this.weight };
  }

  /** Outline extruded along the crankshaft from `from` to `to`. */
  solid(outline: Point[], from: number, to: number, v: number, angle: number, color: string) {
    const solid = { outline, x0: from / COS, x1: to / COS };
    drawSolid(this.ctx, solid, this.place(v, angle), this.tint(color), this.line);
  }

  /** Toothed wheel from `from` to `to`. */
  gear(outline: Point[], from: number, to: number, v: number, angle: number, color: string) {
    const solid = { outline, x0: from / COS, x1: to / COS };
    drawGear(this.ctx, solid, this.place(v, angle), this.tint(color), this.line);
  }

  /** Lines along the near side of a round solid, such as the pleats of a filter. */
  ribs(radius: number, from: number, to: number, v: number, count: number) {
    this.ctx.beginPath();
    for (let index = 1; index < count; index += 1) {
      const a = (index / count) * Math.PI;
      const shift = Math.sin(a) * radius * SIN;
      const height = v + Math.cos(a) * radius;
      this.ctx.moveTo(...this.to(from - shift, height));
      this.ctx.lineTo(...this.to(to - shift, height));
    }
    this.stroke();
  }

  /** Flat shape on the end face of a solid. */
  face(outline: Point[], u: number, v: number, angle: number, color: string) {
    facePolygon(this.ctx, this.place(v, angle), outline, u / COS, this.tint(color), this.line);
  }

  /** Flat shape in the plane of the cut. */
  shape(points: Uv[], color: string, outlined = true) {
    const { ctx } = this;
    this.trace(points);
    ctx.closePath();
    ctx.fillStyle = this.tint(color);
    ctx.fill();
    if (outlined) this.stroke();
  }

  box([left, bottom, right, top]: Box, color: string, outlined = true) {
    this.shape([[left, top], [right, top], [right, bottom], [left, bottom]], color, outlined);
  }

  path(points: Uv[]) {
    this.trace(points);
    this.stroke();
  }

  disc(u: number, v: number, radius: number, color: string) {
    const [x, y] = this.to(u, v);
    this.ctx.beginPath();
    this.ctx.arc(x, y, radius * this.scale, 0, Math.PI * 2);
    this.ctx.fillStyle = this.tint(color);
    this.ctx.fill();
    this.stroke();
  }

  /** Bent pipe through a curve. */
  pipe([from, a, b, to]: [Uv, Uv, Uv, Uv], width: number, color: string) {
    const { ctx } = this;
    const dash = ctx.getLineDash();
    ctx.beginPath();
    ctx.moveTo(...this.to(...from));
    ctx.bezierCurveTo(...this.to(...a), ...this.to(...b), ...this.to(...to));
    ctx.setLineDash([]);
    ctx.lineCap = "butt";
    ctx.strokeStyle = this.line;
    ctx.lineWidth = width * this.scale + this.weight;
    ctx.stroke();
    ctx.strokeStyle = this.tint(color);
    ctx.lineWidth = width * this.scale - this.weight;
    ctx.stroke();
    ctx.setLineDash(dash);
  }

  /** Upright cylinder, shaded across its width. */
  barrel([left, bottom, right, top]: Box, color: string) {
    const at = (share: number) => left + (right - left) * share;
    this.box([left, bottom, right, top], color, false);
    this.box([left, bottom, at(0.2), top], mix(color, INK, 0.24), false);
    this.box([at(0.2), bottom, at(0.42), top], mix(color, "#ffffff", 0.24), false);
    this.box([at(0.78), bottom, right, top], mix(color, INK, 0.14), false);
    this.path([[left, bottom], [left, top], [right, top], [right, bottom], [left, bottom]]);
  }

  private trace(points: Uv[]) {
    this.ctx.beginPath();
    points.forEach(([u, v], index) => {
      if (index === 0) this.ctx.moveTo(...this.to(u, v));
      else this.ctx.lineTo(...this.to(u, v));
    });
  }

  private stroke() {
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = this.line;
    this.ctx.lineWidth = this.weight;
    this.ctx.stroke();
  }
}

export type DrawContext = {
  spec: PromptSpec;
  /** Cylinder count. Small figures draw fewer than the engine has. */
  count: number;
  /** Crank angle that this part follows. */
  crank: number;
  /** Cylinders ignite, so their chambers light up. */
  firing: boolean;
  /** A figure on its own: shafts and chain are shortened. */
  alone: boolean;
};

/* ---------- Outlines that never change ---------- */

const THIN = circle(5, 24);
const JOURNAL = circle(8, 28);
const CRANK_PIN = circle(8, 24, [THROW, 0]);

/** Crank web: the pin at one end, the counterweight at the other. */
const WEB: Point[] = [
  ...Array.from({ length: 13 }, (_, index): Point => {
    const a = ((index / 12) * 2 - 1) * (Math.PI / 3);
    return [THROW + Math.cos(a) * 12, Math.sin(a) * 12];
  }),
  ...Array.from({ length: 21 }, (_, index): Point => {
    const a = Math.PI * (0.6 + (index / 20) * 0.8);
    return [Math.cos(a) * 30, Math.sin(a) * 30];
  }),
];

const CAM_BASE = 9;
const NOSE = 4;
const NOSE_AT = 13;

/** Lift of a flat follower on a cam made of two circles and their tangents. */
function camLift(angle: number): number {
  return Math.max(0, NOSE + NOSE_AT * Math.cos(angle) - CAM_BASE);
}

const CAM: Point[] = (() => {
  const flank = Math.acos((CAM_BASE - NOSE) / NOSE_AT);
  const arc = (from: number, to: number, radius: number, at: number, steps: number) =>
    Array.from({ length: steps + 1 }, (_, index): Point => {
      const a = from + ((to - from) * index) / steps;
      return [at + Math.cos(a) * radius, Math.sin(a) * radius];
    });
  return [
    ...arc(-flank, flank, NOSE, NOSE_AT, 8),
    ...arc(flank, Math.PI * 2 - flank, CAM_BASE, 0, 18),
  ];
})();

const CRANK_SPROCKET = 13;
const CAM_SPROCKET = 26;
const RING_GEAR = sprocket(32, 47, 51);

const GEARS: { format: OutputFormat; drive: number }[] = [
  { format: "markdown", drive: 10 },
  { format: "list", drive: 14 },
  { format: "table", drive: 18 },
  { format: "json", drive: 22 },
];
const GEAR_OUTLINE = new Map(
  [10, 14, 18, 22].map((radius) => [
    radius,
    sprocket(Math.round(radius * 0.65), radius - 2, radius + 2),
  ]),
);

/** Turns of the output shaft for one turn of the crank. No format is neutral. */
export function gearRatio(format: OutputFormat): number {
  const gear = GEARS.find((item) => item.format === format);
  return gear ? gear.drive / (-LAY_SHAFT - gear.drive) : 0;
}

/* ---------- Parts ---------- */

function drawBlock(pen: Pen, { count }: DrawContext) {
  const paint = partPaint("role");
  const inside = mix(paint, SHEET, 0.8);
  const width = blockWidth(count);
  pen.shape([[width, DECK], [width + SIDE, DECK], [width + SIDE, -30], [width, -30]], paint);
  pen.shape(
    [[width, -30], [width + SIDE, -30], [width + SIDE - 12, -50], [width - 12, -50]],
    mix(paint, INK, 0.34),
  );
  pen.shape(
    [[0, DECK], [width, DECK], [width, -30], [width - 12, -50], [12, -50], [0, -30]],
    mix(paint, INK, 0.1),
  );
  pen.shape(
    [[17, 36], [width - 17, 36], [width - 9, 28], [width - 9, -28], [width - 17, -36], [17, -36], [9, -28], [9, 28]],
    inside,
  );
  for (let index = 0; index < count; index += 1) {
    const c = center(index);
    pen.box([c - BORE, 30, c + BORE, DECK + 1], inside, false);
    pen.path([[c - BORE, DECK], [c - BORE, 36]]);
    pen.path([[c + BORE, DECK], [c + BORE, 36]]);
    // Water jacket in the wall to the next cylinder.
    if (index > 0) pen.box([c - 33, 58, c - 27, 108], mix(paint, INK, 0.45));
  }
}

/** `rod` draws one connecting rod, between the two webs that hold it. */
export function drawCrank(pen: Pen, { count, crank, alone }: DrawContext, rod?: (index: number) => void) {
  const paint = partPaint("task");
  const bright = mix(paint, "#ffffff", 0.35);
  pen.solid(JOURNAL, alone ? 6 : -29, center(0) - 13, 0, 0, bright);
  for (let index = 0; index < count; index += 1) {
    const c = center(index);
    const angle = stroke(index, count, crank);
    pen.solid(WEB, c - 13, c - 7, 0, angle, paint);
    pen.solid(CRANK_PIN, c - 7, c + 7, 0, angle, bright);
    rod?.(index);
    pen.solid(WEB, c + 7, c + 13, 0, angle, paint);
    const end = index < count - 1 ? center(index + 1) - 13 : blockWidth(count) + (alone ? 0 : 36);
    pen.solid(JOURNAL, c + 13, end, 0, 0, bright);
  }
}

export function drawPiston(pen: Pen, index: number, { count, crank }: DrawContext) {
  const paint = partPaint("cot");
  const angle = stroke(index, count, crank);
  const c = center(index);
  const z = Math.sin(angle) * THROW;
  const pin = pinHeight(index, count, crank);
  const foot: Uv = [c - z * SIN, Math.cos(angle) * THROW];
  const rod = mix(paint, "#ffffff", 0.42);
  const lean = Math.atan2(foot[0] - c, pin - foot[1]);
  const side = (at: Uv, half: number): Uv => [at[0] + Math.cos(lean) * half, at[1] + Math.sin(lean) * half];
  pen.shape([side([c, pin], -5), side([c, pin], 5), side(foot, 7), side(foot, -7)], rod);
  pen.disc(foot[0], foot[1], 11, rod);
  pen.disc(foot[0], foot[1], 5.5, TASK_PAINT);
  pen.barrel([c - BORE + 1, pin - 13, c + BORE - 1, pin + 18], paint);
  for (const groove of [12, 7]) {
    pen.path([[c - BORE + 1, pin + groove], [c + BORE - 1, pin + groove]]);
  }
  pen.disc(c, pin - 3, 5, STEEL);
}

function drawPistons(pen: Pen, context: DrawContext) {
  for (let index = 0; index < context.count; index += 1) drawPiston(pen, index, context);
}

function drawHead(pen: Pen, { spec, count, crank, firing }: DrawContext) {
  const paint = partPaint("constraints");
  const width = blockWidth(count);
  for (let index = 0; index <= count; index += 1) {
    const u = Math.min(width - 8, Math.max(8, 6 + PITCH * index));
    pen.box([u - 5, HEAD_TOP - 2, u + 5, CAM_AXIS + 4], mix(paint, INK, 0.2));
  }
  const lifts = Array.from({ length: count }, (_, index) => {
    const at = stroke(index, count, crank);
    return [camLift((at - Math.PI * 1.5) / 2), camLift((at - Math.PI * 2.5) / 2)] as const;
  });
  lifts.forEach((pair, index) =>
    pair.forEach((lift, side) => {
      const u = center(index) + (side ? 11 : -11);
      const top = CAM_AXIS - CAM_BASE - lift;
      pen.box([u - 1.5, HEAD_TOP - 4, u + 1.5, top], STEEL);
      pen.box([u - 5, HEAD_TOP, u + 5, top - 4], mix(STEEL, SHEET, 0.5));
      pen.box([u - 6.5, top - 4, u + 6.5, top], STEEL);
    }),
  );
  pen.shape([[width, HEAD_TOP], [width + SIDE, HEAD_TOP], [width + SIDE, DECK], [width, DECK]], paint);
  pen.box([0, DECK, width, HEAD_TOP], mix(paint, INK, 0.1));
  lifts.forEach((pair, index) => {
    const c = center(index);
    const lit = firing && stroke(index, count, crank) < 0.9;
    pen.shape(
      [[c - 20, DECK], [c - 15, DECK + 14], [c + 15, DECK + 14], [c + 20, DECK]],
      lit ? "#f7c948" : mix(paint, SHEET, 0.8),
    );
    pair.forEach((lift, side) => {
      const u = c + (side ? 8 : -8);
      const v = DECK + 7 - lift * 0.8;
      pen.shape([[u - 7, v], [u + 7, v], [u + 1.5, v + 5], [u + 1.5, DECK + 14], [u - 1.5, DECK + 14], [u - 1.5, v + 5]], STEEL);
    });
  });
  // One bolt per rule.
  const bolts = clamp(spec.constraints.filter((rule) => rule.trim()).length, 1, 8);
  for (let index = 0; index < bolts; index += 1) {
    const u = (width * (index + 0.5)) / bolts;
    pen.shape(
      Array.from({ length: 6 }, (_, corner): Uv => {
        const a = (corner / 6) * Math.PI * 2;
        return [u + Math.cos(a) * 6.5, HEAD_TOP - 14 + Math.sin(a) * 6.5];
      }),
      SHEET,
    );
  }
}

function drawCamshaft(pen: Pen, { count, crank, alone }: DrawContext) {
  const paint = partPaint("fewShot");
  const width = blockWidth(count);
  let from = alone ? -4 : -29;
  for (let index = 0; index < count; index += 1) {
    const at = stroke(index, count, crank);
    for (const [offset, peak] of [[-11, 1.5], [11, 2.5]] as const) {
      const u = center(index) + offset;
      pen.solid(THIN, from, u - 5, CAM_AXIS, 0, mix(paint, "#ffffff", 0.35));
      pen.solid(CAM, u - 5, u + 5, CAM_AXIS, Math.PI + (at - Math.PI * peak) / 2, paint);
      from = u + 5;
    }
  }
  pen.solid(THIN, from, width + 8, CAM_AXIS, 0, mix(paint, "#ffffff", 0.35));
}

function drawChain(pen: Pen, { crank, alone }: DrawContext) {
  const paint = partPaint("chaining");
  const top = alone ? 74 : CAM_AXIS;
  const u = -32;
  pen.solid(JOURNAL, u - 9, u - 3, 0, 0, STEEL);
  pen.solid(JOURNAL, u - 9, u - 3, top, 0, STEEL);
  pen.gear(sprocket(13, CRANK_SPROCKET - 3, CRANK_SPROCKET), u - 3, u + 1, 0, crank, paint);
  pen.gear(sprocket(26, CAM_SPROCKET - 3, CAM_SPROCKET), u - 3, u + 1, top, crank / 2, paint);
  for (let hole = 0; hole < 4; hole += 1) {
    const a = (hole / 4) * Math.PI * 2;
    pen.face(circle(4.5, 16, [Math.cos(a) * 14, Math.sin(a) * 14]), u + 1, top, crank / 2, SHEET);
  }

  // The loop hugs both sprockets and runs straight between them.
  const turn = Math.acos((CRANK_SPROCKET - CAM_SPROCKET) / top);
  const loop: Uv[] = [];
  const arc = (from: number, to: number, radius: number, v: number) => {
    for (let step = 0; step <= 20; step += 1) {
      const a = from + ((to - from) * step) / 20;
      loop.push([u - Math.sin(a) * radius * SIN, v + Math.cos(a) * radius]);
    }
  };
  arc(-turn, turn, CAM_SPROCKET, top);
  arc(turn, Math.PI * 2 - turn, CRANK_SPROCKET, 0);
  const { ctx, scale } = pen;
  const dash = ctx.getLineDash();
  const run = (width: number, color: string) => {
    ctx.beginPath();
    loop.forEach((point, index) => {
      if (index === 0) ctx.moveTo(...pen.to(...point));
      else ctx.lineTo(...pen.to(...point));
    });
    ctx.closePath();
    ctx.lineJoin = "round";
    ctx.lineCap = "butt";
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ctx.setLineDash([]);
  run(7 * scale + pen.weight, pen.line);
  run(Math.max(1, 7 * scale - pen.weight), pen.tint(mix(paint, "#ffffff", 0.45)));
  ctx.setLineDash([3.2 * scale, 4.8 * scale]);
  ctx.lineDashOffset = -crank * CRANK_SPROCKET * scale;
  run(Math.max(1, 7 * scale - pen.weight), pen.tint(mix(paint, INK, 0.3)));
  ctx.lineDashOffset = 0;
  ctx.setLineDash(dash);
}

function drawIntake(pen: Pen, { count }: DrawContext) {
  const paint = partPaint("tot");
  const width = blockWidth(count);
  for (let index = 0; index < count; index += 1) {
    const c = center(index);
    pen.pipe([[c + 6, PLENUM - 8], [c + 6, 222], [c + 22, 214], [c + 22, HEAD_TOP - 2]], 14, paint);
  }
  pen.solid(circle(17, 40), 2, width - 2, PLENUM, 0, paint);
  pen.face(circle(9, 24), width - 2, PLENUM, 0, mix(paint, INK, 0.3));
}

function drawInjection(pen: Pen, { spec, count }: DrawContext) {
  const paint = partPaint("rag");
  const width = blockWidth(count);
  for (let index = 0; index < count; index += 1) {
    const u = center(index) + 9;
    pen.box([u - 2, RAIL - 26, u + 2, RAIL - 18], STEEL);
    pen.box([u - 5, RAIL - 19, u + 5, RAIL - 2], paint);
  }
  pen.solid(circle(5.5, 24), 14, width + 16, RAIL, 0, paint);
  const tank: Box = [width + 14, 206, width + 50, 258];
  pen.barrel(tank, paint);
  pen.box([tank[0] + 8, tank[3], tank[2] - 8, tank[3] + 7], mix(paint, INK, 0.3));
  // One full window per source.
  const sources = clamp(spec.documents.length, 1, 4);
  for (let index = 0; index < 4; index += 1) {
    const v = tank[1] + 7 + index * 10.5;
    pen.box([tank[0] + 11, v, tank[2] - 11, v + 6.5], index < sources ? mix(paint, INK, 0.55) : SHEET);
  }
}

function drawFilter(pen: Pen) {
  const paint = partPaint("meta");
  pen.solid(circle(25, 40), -68, -60, PLENUM, 0, paint);
  pen.solid(circle(22, 40), -60, -16, PLENUM, 0, mix(paint, SHEET, 0.68));
  pen.ribs(22, -60, -16, PLENUM, 15);
  pen.solid(circle(25, 40), -16, -8, PLENUM, 0, paint);
  pen.solid(circle(11, 28), -8, 2, PLENUM, 0, mix(paint, "#ffffff", 0.35));
}

function drawFlywheel(pen: Pen, { spec, count, crank }: DrawContext) {
  const paint = partPaint("selfConsistency");
  const u = blockWidth(count) + 48;
  pen.gear(RING_GEAR, u - 6, u + 1, 0, crank, paint);
  pen.solid(circle(45), u + 1, u + 6, 0, crank, paint);
  // One hole per attempt.
  const holes = clamp(spec.consistencyRuns, 3, 9);
  for (let index = 0; index < holes; index += 1) {
    const a = (index / holes) * Math.PI * 2;
    const hole = circle(holes > 6 ? 7 : 9, 20, [Math.cos(a) * 30, Math.sin(a) * 30]);
    pen.face(hole, u + 6, 0, crank, SHEET);
  }
  pen.solid(circle(13, 32), u + 6, u + 12, 0, crank, mix(paint, "#ffffff", 0.35));
}

function drawGearbox(pen: Pen, { spec, count, crank }: DrawContext) {
  const paint = partPaint("structured");
  const inside = mix(paint, SHEET, 0.8);
  const left = blockWidth(count) + 96;
  const at = (u: number, v: number): Uv => [left + u, v];
  pen.solid(circle(7, 24), left - 14, left + 2, 0, 0, STEEL);
  pen.shape([at(GEARBOX, 30), at(GEARBOX + SIDE, 30), at(GEARBOX + SIDE, -62), at(GEARBOX, -62)], paint);
  pen.shape(
    [at(0, 46), at(12, 46), at(24, 30), at(GEARBOX, 30), at(GEARBOX, -62), at(24, -62), at(12, -56), at(0, -56)],
    mix(paint, INK, 0.1),
  );
  pen.box([left + 14, -56, left + GEARBOX - 6, 24], inside);

  // One pair of gears per answer format. Only the chosen pair drives the output.
  let shaft = left + 14;
  const top = crank * 0.6;
  const pairs = GEARS.map((gear, index) => ({ ...gear, u: left + 29 + index * 19 }));
  const chosen = pairs.find((gear) => gear.format === spec.outputFormat);
  const idle = pen.lighter();
  for (const { drive, format, u } of pairs) {
    const driven = -LAY_SHAFT - drive;
    const engaged = format === chosen?.format;
    const color = engaged ? mix(paint, INK, 0.12) : mix(paint, SHEET, 0.66);
    const wheel = engaged ? pen : idle;
    pen.solid(THIN, shaft, u - 3, LAY_SHAFT, 0, STEEL);
    wheel.gear(GEAR_OUTLINE.get(driven) as Point[], u - 3, u + 3, LAY_SHAFT, (-top * drive) / driven, color);
    pen.solid(THIN, shaft, u - 3, 0, 0, STEEL);
    wheel.gear(GEAR_OUTLINE.get(drive) as Point[], u - 3, u + 3, 0, top, color);
    shaft = u + 3;
  }
  pen.solid(THIN, shaft, left + GEARBOX - 6, LAY_SHAFT, 0, STEEL);
}

/** The wheel shows what the engine delivers: its colour follows the score. */
export function drawWheel(pen: Pen, count: number, angle: number, color: string) {
  const u = blockWidth(count) + 96 + GEARBOX + SIDE + 26;
  pen.solid(circle(7, 24), u - 46, u - 7, LAY_SHAFT, 0, STEEL);
  pen.solid(circle(37), u - 7, u + 8, LAY_SHAFT, angle, mix(INK, SHEET, 0.12));
  pen.face(circle(27), u + 8, LAY_SHAFT, angle, color);
  for (let index = 0; index < 5; index += 1) {
    const a = (index / 5) * Math.PI * 2;
    pen.face(circle(6, 16, [Math.cos(a) * 17, Math.sin(a) * 17]), u + 8, LAY_SHAFT, angle, SHEET);
  }
  pen.solid(circle(7, 24), u + 8, u + 13, LAY_SHAFT, angle, STEEL);
}

export function wheelBox(count: number): Box {
  const u = blockWidth(count) + 96 + GEARBOX + SIDE + 26;
  return [u - 28, LAY_SHAFT - 37, u + 30, LAY_SHAFT + 37];
}

type Part = {
  draw: (pen: Pen, context: DrawContext) => void;
  /** Area it covers in the assembled engine. */
  box: (width: number) => Box;
  /** Areas that answer to the pointer, where `box` would cover another part. */
  touch?: (width: number) => Box[];
  /** Where the part waits, away from its place, before the engine starts. */
  apart: Uv;
  /** Turn in the assembly, from 0 (first) to 1 (last). */
  turn: number;
  /** Point its warning and its name tag are tied to. */
  anchor: (width: number, crank: number) => Uv;
  /** Figure of the part on its own. */
  alone: { count: number; box: Box };
};

export const ENGINE_PARTS: Record<PartId, Part> = {
  role: {
    draw: drawBlock,
    box: (width) => [0, -50, width + SIDE, DECK],
    apart: [0, 0],
    turn: 0,
    anchor: () => [6, -40],
    alone: { count: 2, box: [0, -50, 151, DECK] },
  },
  task: {
    draw: drawCrank,
    box: (width) => [-29, -34, width + 36, 34],
    apart: [0, -88],
    turn: 0,
    anchor: () => [-22, 0],
    alone: { count: 2, box: [2, -34, 136, 34] },
  },
  cot: {
    draw: drawPistons,
    box: (width) => [8, 38, width - 8, 114],
    apart: [0, 52],
    turn: 0.15,
    anchor: (width, crank) => {
      const count = Math.round((width - 12) / PITCH);
      return [center(count - 1) + 12, pinHeight(count - 1, count, crank) + 2];
    },
    alone: { count: 1, box: [center(0) - 23, -14, center(0) + 23, 116] },
  },
  constraints: {
    draw: drawHead,
    box: (width) => [0, DECK, width + SIDE, CAM_AXIS - 10],
    apart: [0, 72],
    turn: 0.35,
    anchor: (width) => [width + 12, 140],
    alone: { count: 2, box: [0, DECK - 4, 151, CAM_AXIS + 6] },
  },
  fewShot: {
    draw: drawCamshaft,
    box: (width) => [-10, CAM_AXIS - 12, width + 10, CAM_AXIS + 16],
    apart: [0, 98],
    turn: 0.5,
    anchor: (width) => [width + 4, CAM_AXIS],
    alone: { count: 2, box: [-6, CAM_AXIS - 18, 142, CAM_AXIS + 18] },
  },
  chaining: {
    draw: drawChain,
    box: () => [-50, -15, -14, CAM_AXIS + 28],
    apart: [-48, 0],
    turn: 0.65,
    anchor: () => [-44, 96],
    alone: { count: 1, box: [-50, -16, -14, 103] },
  },
  tot: {
    draw: drawIntake,
    box: (width) => [0, 200, width + 8, PLENUM + 18],
    apart: [0, 122],
    turn: 0.7,
    anchor: (width) => [width - 16, PLENUM + 14],
    alone: { count: 3, box: [-4, HEAD_TOP - 2, 202, PLENUM + 18] },
  },
  rag: {
    draw: drawInjection,
    box: (width) => [14, 206, width + 50, 266],
    // The rail runs under the intake, and only the tank stands beside it.
    touch: (width) => [
      [14, 206, width + 14, RAIL + 8],
      [width + 14, 206, width + 50, 266],
    ],
    apart: [34, 122],
    turn: 0.8,
    anchor: (width) => [width + 46, 236],
    alone: { count: 1, box: [10, 202, 124, 267] },
  },
  meta: {
    draw: drawFilter,
    box: () => [-82, PLENUM - 26, 4, PLENUM + 26],
    apart: [-44, 122],
    turn: 0.9,
    anchor: () => [-72, PLENUM],
    alone: { count: 1, box: [-84, PLENUM - 27, 10, PLENUM + 27] },
  },
  selfConsistency: {
    draw: drawFlywheel,
    box: (width) => [width + 14, -52, width + 86, 52],
    apart: [34, 0],
    turn: 0.55,
    anchor: (width) => [width + 56, 42],
    alone: { count: 1, box: [84, -53, 160, 53] },
  },
  structured: {
    draw: drawGearbox,
    box: (width) => [width + 84, -62, width + 96 + GEARBOX + SIDE, 46],
    apart: [68, 0],
    turn: 0.75,
    anchor: (width) => [width + 190, 22],
    alone: { count: 1, box: [152, -64, 295, 48] },
  },
};

/** How far the wheel waits from its place. */
export const WHEEL_APART: Uv = [96, 0];

/** Back to front. The pistons are drawn with the crank, whose webs hold their rods. */
export const DRAW_ORDER: PartId[] = [
  "chaining",
  "meta",
  "tot",
  "rag",
  "role",
  "task",
  "constraints",
  "fewShot",
  "selfConsistency",
  "structured",
];

/**
 * Colours of a part. `paint` runs from 0 (bare metal) to 1 (enamelled), and
 * `alarm` turns the outline red, for a part that is empty or missing.
 */
export function partLook(paint: number, alarm: number, lit = 0, dim = 0) {
  const outline = mix(mix("#6d877d", INK, Math.max(paint, lit)), ALARM, alarm);
  return {
    tint: (color: string) =>
      mix(mix(mix(ENAMEL, SHEET, alarm), color, paint), ENAMEL, dim * 0.8),
    line: mix(outline, ENAMEL, dim * 0.68),
  };
}

/** One part on its own, fitted into a square of `size` pixels. */
export function drawPartFigure(
  ctx: CanvasRenderingContext2D,
  id: PartId,
  spec: PromptSpec,
  size: number,
  paint: number,
  alarm = 0,
) {
  const { draw, alone } = ENGINE_PARTS[id];
  const [left, bottom, right, top] = alone.box;
  const room = size - 5;
  const scale = Math.min(room / (right - left), room / (top - bottom), 1.25);
  const { tint, line } = partLook(paint, alarm);
  const pen = new Pen(
    ctx,
    size / 2 - ((left + right) / 2) * scale,
    size / 2 + ((bottom + top) / 2) * scale,
    scale,
    tint,
    line,
    size > 80 ? 1.5 : 1.1,
  );
  draw(pen, { spec, count: alone.count, crank: 0.5, firing: false, alone: true });
}
