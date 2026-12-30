import { SHAFT_ORDER, type PartId } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { PromptSpec } from "@/lib/engine/types";
import { INK, STEEL, alongShaft, circle, drawSolid, facePolygon, mix, type Placement } from "./draw";
import { ALARM, SHEET, drawPart, partFront } from "./parts";

/* Sizes in machine units; the scene scales them to the canvas. */
const WIDE_SLOT = 80;
const TIGHT_SLOT = 62;
const INTAKE = 68;
const OUTPUT = 128;
const HEIGHT = 204;
const AXIS = 96;
const RAIL_TOP = 82;
const BED_TOP = 70;
const MAX_SCALE = 1.7;

const PANEL = "#b9cdbd";
const TEST_RUN = 4;

export type SceneInput = {
  spec: PromptSpec;
  states: Record<PartId, PartState>;
  /** Quality score, 0 to 100. It sets the speed and the smoothness. */
  score: number;
  /** Keeps turning until switched off. */
  running: boolean;
  active: PartId | null;
};

type Slot = { open: number; seat: number; health: number; angle: number };

function isHealthy(state: PartState): boolean {
  return state === "working" || state === "optional";
}

/**
 * The engine. Fitted parts close up into one block. A part that works turns with
 * the shaft and closes its bay of the frame; an empty or missing part leaves the
 * bay open, smokes, and does not turn.
 */
export class EngineScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly slots = new Map<PartId, Slot>();
  private input: SceneInput | null = null;
  private drive = 0;
  private wheel = 0;
  private time = 0;
  private testLeft = 0;
  private frame = 0;
  private last = 0;
  private width = 0;
  private height = 0;
  private visible = true;
  private bays: { id: PartId; from: number; to: number }[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: boolean,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    this.ctx = ctx;
    for (const id of SHAFT_ORDER) {
      this.slots.set(id, { open: 0, seat: 0, health: 0, angle: -0.35 });
    }
  }

  resize(width: number, height: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }

  update(input: SceneInput) {
    const changed = this.input?.spec !== input.spec;
    this.input = input;
    if (this.still) {
      for (const id of SHAFT_ORDER) Object.assign(this.slot(id), this.goal(id));
      this.draw();
      return;
    }
    // Every change gets a short test run, so its effect can be seen.
    if (changed) this.testLeft = TEST_RUN;
    this.wake();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.wake();
  }

  /** Part drawn at a horizontal position on the canvas. */
  partAt(x: number): PartId | null {
    return this.bays.find((bay) => x >= bay.from && x < bay.to)?.id ?? null;
  }

  destroy() {
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private slot(id: PartId): Slot {
    return this.slots.get(id) as Slot;
  }

  private goal(id: PartId): Pick<Slot, "open" | "seat" | "health"> {
    const state = this.input?.states[id] ?? "off";
    return {
      open: state === "off" ? 0 : 1,
      seat: state === "off" || state === "needed" ? 0 : 1,
      health: isHealthy(state) ? 1 : 0,
    };
  }

  private wake() {
    if (this.frame || this.still || !this.visible || !this.input) return;
    this.last = performance.now();
    this.frame = window.requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.time += dt;
    this.testLeft = Math.max(0, this.testLeft - dt);
    const input = this.input;
    if (!input) return;

    let moving = false;
    const ease = 1 - Math.exp(-dt * 8);
    const approach = (value: number, goal: number) => {
      const next = value + (goal - value) * ease;
      if (Math.abs(goal - next) < 0.003) return goal;
      moving = true;
      return next;
    };

    const canStart = isHealthy(input.states.task);
    const wanted = canStart && (input.running || this.testLeft > 0) ? 1 : 0;
    this.drive += (wanted - this.drive) * (1 - Math.exp(-dt * 2.2));
    if (this.drive < 0.01 && !wanted) this.drive = 0;
    if (this.drive > 0 || wanted) moving = true;

    const rough = 1 - input.score / 100;
    const misfire = 1 + rough * 1.1 * Math.sin(this.time * 8.3) * Math.sin(this.time * 5.1 + 1);
    const speed = this.drive * (0.5 + (input.score / 100) * 4.2) * Math.max(0.05, misfire);
    this.wheel += speed * dt;

    for (const id of SHAFT_ORDER) {
      const slot = this.slot(id);
      const goal = this.goal(id);
      slot.open = approach(slot.open, goal.open);
      slot.seat = approach(slot.seat, goal.seat);
      slot.health = approach(slot.health, goal.health);
      slot.angle += speed * dt * slot.health;
    }

    this.draw();
    this.frame = moving && this.visible ? window.requestAnimationFrame(this.tick) : 0;
  };

  private draw() {
    if (!this.input || !this.width) return;
    const { ctx, width, height, input } = this;
    ctx.clearRect(0, 0, width, height);

    const slots = SHAFT_ORDER.map((id) => ({ id, ...this.slot(id) }));
    const fitted = slots.reduce((sum, slot) => sum + slot.open, 0);
    // A long engine packs its parts closer, so they stay readable on a phone.
    const pitch = Math.max(TIGHT_SLOT, Math.min(WIDE_SLOT, WIDE_SLOT - (fitted - 5) * 4));
    const units = INTAKE + OUTPUT + fitted * pitch;
    const scale = Math.min(width / units, height / HEIGHT, MAX_SCALE);
    const rough = 1 - input.score / 100;
    const shake = this.drive * rough * rough * 3.2 * Math.sin(this.time * 46);
    const left = (width - units * scale) / 2;
    const axis = (height - HEIGHT * scale) / 2 + AXIS * scale + shake;

    const u = (value: number) => value * scale;
    const rect = (x: number, y: number, w: number, h: number, fill: string | null, line: string) => {
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle = line;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x, y, w, h);
    };

    // Frame: closed bays join into one housing, open bays stay dashed.
    let x = left + u(INTAKE);
    this.bays = [];
    for (const slot of slots) {
      const wide = u(slot.open * pitch);
      if (wide > 1) {
        const top = axis - u(RAIL_TOP);
        const bed = axis + u(BED_TOP);
        this.bays.push({ id: slot.id, from: x, to: x + wide });
        if (slot.health > 0.02) {
          ctx.globalAlpha = slot.health;
          ctx.fillStyle = input.active === slot.id ? mix(PANEL, SHEET, 0.6) : PANEL;
          ctx.fillRect(x, top, wide + 0.5, bed - top);
          rect(x, top, wide, u(10), STEEL, INK);
          rect(x, bed, wide, u(18), STEEL, INK);
          ctx.globalAlpha = 1;
        }
        if (slot.health < 0.98) {
          ctx.save();
          ctx.globalAlpha = 1 - slot.health;
          if (input.active === slot.id) {
            ctx.fillStyle = mix(PANEL, SHEET, 0.75);
            ctx.fillRect(x, top, wide, bed - top);
          }
          ctx.setLineDash([5, 4]);
          rect(x + 1, top, wide - 2, u(10), null, ALARM);
          rect(x + 1, bed, wide - 2, u(18), null, ALARM);
          ctx.restore();
        }
        if (wide > 34) this.engrave(slot.id, x + wide / 2, bed + u(9), scale, slot.health);
      }
      x += wide;
    }
    const right = x;

    this.drawIntake(left, axis, scale);

    // Shaft and parts, back to front.
    let from = left + u(INTAKE) - 1;
    let joined = true;
    x = left + u(INTAKE);
    for (const slot of slots) {
      const wide = u(slot.open * pitch);
      if (wide <= 1) continue;
      const center = x + wide / 2 - u(4);
      const front = center + alongShaft(partFront(slot.id, input.spec), scale);
      const solid = joined && slot.health > 0.5;
      this.drawShaft(from, center, axis, scale, solid ? 15 : 7);
      if (slot.seat < 0.98) this.drawSocket(center, axis, scale, 1 - slot.seat);
      if (slot.seat > 0.02) {
        const place: Placement = {
          x: center,
          y: axis - (1 - slot.seat) * u(90),
          scale: scale * (0.7 + 0.3 * slot.seat),
          angle: slot.angle,
        };
        ctx.globalAlpha = Math.min(1, slot.seat * 1.4);
        drawPart(ctx, slot.id, input.spec, place, slot.health, 1 - slot.health);
        ctx.globalAlpha = 1;
      }
      if (slot.health < 0.6) this.drawAlarm(x + wide / 2, axis, scale);
      from = slot.seat > 0.5 ? front : center;
      joined = slot.health > 0.5;
      x += wide;
    }

    this.drawShaft(from, right + u(44), axis, scale, joined ? 15 : 7);
    this.drawOutput(right + u(56), axis, scale);
  }

  private engrave(id: PartId, x: number, y: number, scale: number, health: number) {
    const { ctx, input } = this;
    const label =
      id === "task" ? (input?.spec.locale === "fr" ? "Tâche" : "Task") : TECHNIQUE_MAP[id].code;
    ctx.fillStyle = mix(ALARM, INK, health);
    ctx.font = `650 ${Math.min(14, Math.max(9.5, 12.5 * scale))}px ${getComputedStyle(this.canvas).fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);
  }

  private drawIntake(left: number, axis: number, scale: number) {
    const place: Placement = { x: left + 38 * scale, y: axis, scale, angle: 0 };
    drawSolid(this.ctx, { outline: circle(34), x0: -14, x1: 14 }, place, STEEL, INK);
    drawSolid(this.ctx, { outline: circle(20), x0: 14, x1: 24 }, place, STEEL, INK);
  }

  /** The flywheel shows what the engine delivers: its colour follows the score. */
  private drawOutput(x: number, axis: number, scale: number) {
    const score = this.input?.score ?? 0;
    const paint = score >= 80 ? "#2c9a83" : score >= 50 ? "#e6ab2e" : "#d4533a";
    const place: Placement = { x, y: axis, scale, angle: this.wheel };
    drawSolid(this.ctx, { outline: circle(74, 60), x0: -12, x1: 12 }, place, paint, INK);
    facePolygon(this.ctx, place, circle(60, 48), 12, mix(paint, INK, 0.16), INK);
    for (let index = 0; index < 5; index += 1) {
      const a = (index / 5) * Math.PI * 2;
      const hole = circle(13, 20, [Math.cos(a) * 39, Math.sin(a) * 39]);
      facePolygon(this.ctx, place, hole, 12, SHEET, INK);
    }
    drawSolid(this.ctx, { outline: circle(17), x0: 12, x1: 24 }, place, paint, INK);
  }

  private drawSocket(x: number, axis: number, scale: number, alpha: number) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.setLineDash([5, 4]);
    facePolygon(ctx, { x, y: axis, scale, angle: 0 }, circle(50), 0, null, ALARM);
    ctx.restore();
  }

  private drawAlarm(x: number, axis: number, scale: number) {
    const { ctx } = this;
    const top = axis - (RAIL_TOP - 5) * scale;
    if (this.drive > 0.05) {
      for (let puff = 0; puff < 3; puff += 1) {
        const life = (this.time * 0.7 + puff / 3) % 1;
        ctx.globalAlpha = (1 - life) * 0.75 * this.drive;
        ctx.beginPath();
        ctx.arc(
          x + Math.sin((life + puff) * 5) * 7 * scale,
          top + (34 - life * 46) * scale,
          (4 + life * 9) * scale,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = mix(STEEL, INK, 0.25);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const r = Math.max(8, 10 * scale);
    ctx.beginPath();
    ctx.arc(x, top, r, 0, Math.PI * 2);
    ctx.fillStyle = ALARM;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - r * 0.13, top - r * 0.55, r * 0.26, r * 0.65);
    ctx.fillRect(x - r * 0.13, top + r * 0.3, r * 0.26, r * 0.26);
  }

  private drawShaft(from: number, to: number, y: number, scale: number, radius: number) {
    if (to <= from) return;
    const { ctx } = this;
    const r = radius * scale;
    const bands: [number, number, string][] = [
      [-1, -0.35, mix(STEEL, "#ffffff", 0.55)],
      [-0.35, 0.35, STEEL],
      [0.35, 1, mix(STEEL, INK, 0.35)],
    ];
    for (const [top, bottom, fill] of bands) {
      ctx.fillStyle = fill;
      ctx.fillRect(from, y + top * r, to - from, (bottom - top) * r + 0.5);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    for (const edge of [-r, r]) {
      ctx.beginPath();
      ctx.moveTo(from, y + edge);
      ctx.lineTo(to, y + edge);
      ctx.stroke();
    }
  }
}
