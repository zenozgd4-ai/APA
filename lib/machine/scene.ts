import { PART_ORDER, type PartId } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { PromptSpec } from "@/lib/engine/types";
import { INK, STEEL, mix } from "./draw";
import {
  ALARM,
  DRAW_ORDER,
  ENGINE_NAME,
  ENGINE_PARTS,
  Pen,
  WHEEL_APART,
  blockWidth,
  cylinders,
  drawCrank,
  drawPiston,
  drawWheel,
  gearRatio,
  partLook,
  wheelBox,
  type Box,
  type DrawContext,
} from "./parts";

const ASSEMBLE_SECONDS = 1.7;
const SEPARATE_SECONDS = 1.1;
/** Share of the assembly that one part needs to reach its place. */
const TRAVEL = 0.42;
/** A prompt run is short, so the engine turns at least this long for it. */
const RUN_SECONDS = 5;

const LABELS_FROM = 640;
const LABEL_ROOM = { left: 88, right: 112 };
const LABEL_STEP = 35;

export type SceneInput = {
  spec: PromptSpec;
  states: Record<PartId, PartState>;
  /** Quality score, 0 to 100. It sets the speed and the smoothness. */
  score: number;
  /** The engine is switched on. */
  on: boolean;
  /** A prompt is being run. */
  busy: boolean;
  active: PartId | null;
};

type Slot = {
  /** 1 when the technique is in use and works. */
  paint: number;
  /** 1 when the part is empty or missing. */
  alarm: number;
  /** 1 when the part is missing, so only its place is drawn. */
  ghost: number;
  /** Crank angle the part follows. It stands still while the part is faulty. */
  crank: number;
};

function smooth(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function isFaulty(state: PartState): boolean {
  return state === "empty" || state === "needed";
}

/**
 * The engine. Its parts wait apart, each in front of its place. Switched on, they
 * close up into one engine, which then runs as well as the prompt is good. A part
 * that is empty or missing stays red, smokes, and does not move.
 */
export class EngineScene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly slots = new Map<PartId, Slot>();
  private input: SceneInput | null = null;
  /** 0 when the parts are apart, 1 when the engine is assembled. */
  private fit = 0;
  private drive = 0;
  private crank = 0.5;
  private wheel = 0;
  private time = 0;
  private runLeft = 0;
  private frame = 0;
  private last = 0;
  private width = 0;
  private height = 0;
  private visible = true;
  private family = "sans-serif";
  private areas: { id: PartId; box: Box }[] = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: boolean,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    this.ctx = ctx;
    for (const id of PART_ORDER) {
      this.slots.set(id, { paint: 0, alarm: 0, ghost: 0, crank: this.crank });
    }
  }

  resize(width: number, height: number) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = width;
    this.height = height;
    this.family = getComputedStyle(this.canvas).fontFamily;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.draw();
  }

  update(input: SceneInput) {
    if (input.busy && !this.input?.busy) this.runLeft = RUN_SECONDS;
    this.input = input;
    if (this.still) {
      // Reduced motion: show the result of each step without the way there.
      for (const id of PART_ORDER) Object.assign(this.slot(id), this.goal(id));
      this.fit = input.on ? 1 : 0;
      this.draw();
      return;
    }
    this.wake();
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.wake();
  }

  /** Part drawn at a point of the canvas. */
  partAt(x: number, y: number): PartId | null {
    const hit = this.areas.find(
      ({ box: [left, top, right, bottom] }) => x >= left && x <= right && y >= top && y <= bottom,
    );
    return hit?.id ?? null;
  }

  destroy() {
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private slot(id: PartId): Slot {
    return this.slots.get(id) as Slot;
  }

  private faulty(id: PartId): boolean {
    return isFaulty(this.input?.states[id] ?? "off");
  }

  private goal(id: PartId): Pick<Slot, "paint" | "alarm" | "ghost"> {
    const state = this.input?.states[id] ?? "off";
    return {
      paint: state === "working" || state === "optional" ? 1 : 0,
      alarm: isFaulty(state) ? 1 : 0,
      ghost: state === "needed" ? 1 : 0,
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
    const input = this.input;
    if (!input) return;
    this.time += dt;
    this.runLeft = Math.max(0, this.runLeft - dt);

    let moving = false;
    const ease = 1 - Math.exp(-dt * 8);
    for (const id of PART_ORDER) {
      const slot = this.slot(id);
      const goal = this.goal(id);
      for (const key of ["paint", "alarm", "ghost"] as const) {
        const next = slot[key] + (goal[key] - slot[key]) * ease;
        const arrived = Math.abs(goal[key] - next) < 0.004;
        slot[key] = arrived ? goal[key] : next;
        if (!arrived) moving = true;
      }
    }

    const on = input.on || input.busy || this.runLeft > 0;
    if (on) this.fit = Math.min(1, this.fit + dt / ASSEMBLE_SECONDS);
    // The parts only let go once the crank stands still.
    else if (this.drive === 0) this.fit = Math.max(0, this.fit - dt / SEPARATE_SECONDS);

    const turning = on && this.fit === 1 && !this.faulty("task") ? 1 : 0;
    this.drive += (turning - this.drive) * (1 - Math.exp(-dt * (turning ? 1.6 : 4)));
    if (this.drive < 0.02 && !turning) this.drive = 0;
    const settled = this.fit === (on ? 1 : 0) && this.drive === 0 && turning === 0;
    if (!settled || this.runLeft > 0) moving = true;

    const quality = input.score / 100;
    const misfire =
      1 + (1 - quality) * 1.2 * Math.sin(this.time * 8.3) * Math.sin(this.time * 5.1 + 1);
    const step = dt * this.drive * (1 + quality * 6.5) * Math.max(0.05, misfire);
    this.crank += step;
    for (const id of PART_ORDER) {
      // A camshaft needs its chain, so it stops with it.
      const stuck = this.faulty(id) || (id === "fewShot" && this.faulty("chaining"));
      if (!stuck) this.slot(id).crank = this.crank;
    }
    if (!this.faulty("structured")) {
      this.wheel -= step * 0.6 * gearRatio(input.spec.outputFormat);
    }

    this.draw();
    this.frame = moving && this.visible ? window.requestAnimationFrame(this.tick) : 0;
  };

  /** Share of the way to its place that a part has covered. */
  private seated(turn: number): number {
    return smooth((this.fit - turn * (1 - TRAVEL)) / TRAVEL);
  }

  private draw() {
    const { ctx, width, height, input } = this;
    if (!input || !width) return;
    ctx.clearRect(0, 0, width, height);

    const count = cylinders(input.spec);
    const block = blockWidth(count);
    const wheel = wheelBox(count);

    const shift = (id: PartId): [number, number] => {
      const { apart, turn } = ENGINE_PARTS[id];
      const away = 1 - this.seated(turn);
      return [apart[0] * away, apart[1] * away];
    };

    // The view follows the parts, so it closes in as they come together.
    const wheelAway = WHEEL_APART[0] * (1 - this.seated(1));
    let [left, bottom, right, top] = [wheel[0], wheel[1], wheel[2] + wheelAway, wheel[3]];
    for (const id of PART_ORDER) {
      const [du, dv] = shift(id);
      const [l, b, r, t] = ENGINE_PARTS[id].box(block);
      left = Math.min(left, l + du);
      bottom = Math.min(bottom, b + dv);
      right = Math.max(right, r + du);
      top = Math.max(top, t + dv);
    }
    const labelled = width >= LABELS_FROM;
    const roomLeft = labelled ? LABEL_ROOM.left : 2;
    const roomRight = labelled ? LABEL_ROOM.right : 2;
    const scale = Math.min(
      (width - roomLeft - roomRight) / (right - left),
      (height - 8) / (top - bottom),
      1.5,
    );
    const rough = 1 - input.score / 100;
    const shake = this.drive * rough * rough * 3 * Math.sin(this.time * 46);
    const x = roomLeft + (width - roomLeft - roomRight) / 2 - ((left + right) / 2) * scale;
    const y = height / 2 + ((bottom + top) / 2) * scale + shake;

    const pen = (id: PartId) => {
      const slot = this.slot(id);
      const [du, dv] = shift(id);
      const { tint, line } = partLook(slot.paint, slot.alarm);
      const weight = input.active === id ? 2.4 : scale < 0.62 ? 1.1 : 1.4;
      return new Pen(ctx, x + du * scale, y - dv * scale, scale, tint, line, weight);
    };
    const context = (id: PartId): DrawContext => ({
      spec: input.spec,
      count,
      // Valves follow the camshaft, not the head they sit in.
      crank: this.slot(id === "constraints" ? "fewShot" : id).crank,
      firing: this.drive > 0.3 && !this.faulty("cot"),
      alone: false,
    });
    /** A missing part is only hinted at, so its place reads as open. */
    const styled = (id: PartId, paint: () => void) => {
      const before = ctx.globalAlpha;
      ctx.globalAlpha = 1 - this.slot(id).ghost * 0.58;
      paint();
      ctx.globalAlpha = before;
    };

    for (const id of DRAW_ORDER) {
      if (id === "task") {
        const crankPen = pen("task");
        const pistonPen = pen("cot");
        styled("task", () =>
          drawCrank(crankPen, context("task"), (index) =>
            styled("cot", () => drawPiston(pistonPen, index, context("cot"))),
          ),
        );
      } else {
        styled(id, () => ENGINE_PARTS[id].draw(pen(id), context(id)));
      }
    }

    const { score } = input;
    drawWheel(
      new Pen(ctx, x + wheelAway * scale, y, scale, (color) => color, INK, 1.4),
      count,
      this.wheel,
      score >= 80 ? "#2c9a83" : score >= 50 ? "#e6ab2e" : "#d4533a",
    );

    const toCanvas = (id: PartId, [u, v]: [number, number]): [number, number] => {
      const [du, dv] = shift(id);
      return [x + (u + du) * scale, y - (v + dv) * scale];
    };
    // Small parts sit on top of large ones, so they are found first.
    this.areas = PART_ORDER.map((id) => {
      const [l, b, r, t] = ENGINE_PARTS[id].box(block);
      const [x0, y1] = toCanvas(id, [l, b]);
      const [x1, y0] = toCanvas(id, [r, t]);
      return { id, box: [x0, y0, x1, y1] as Box };
    }).sort((a, b) => area(a.box) - area(b.box));

    const anchors = PART_ORDER.map((id) => ({
      id,
      side: ENGINE_PARTS[id].label,
      at: toCanvas(id, ENGINE_PARTS[id].anchor(block, this.slot(id).crank)),
    }));
    if (labelled) {
      this.drawLabels(anchors.filter(({ side }) => side === "left"), "left");
      this.drawLabels(anchors.filter(({ side }) => side === "right"), "right");
    }
    for (const { id, at } of anchors) {
      if (this.slot(id).alarm > 0.4) this.drawAlarm(at, scale);
    }
    if (!labelled && input.active) {
      const anchor = anchors.find(({ id }) => id === input.active);
      if (anchor) this.drawTag(anchor.id, anchor.at);
    }
  }

  private names(id: PartId): [string, string] {
    const locale = this.input?.spec.locale ?? "en";
    const code = id === "task" ? (locale === "fr" ? "Tâche" : "Task") : TECHNIQUE_MAP[id].code;
    return [code, ENGINE_NAME[id][locale]];
  }

  /** One column of names, each tied to its part. */
  private drawLabels(
    anchors: { id: PartId; at: [number, number] }[],
    side: "left" | "right",
  ) {
    const { ctx, width, height, input } = this;
    const rows = [...anchors]
      .sort((a, b) => a.at[1] - b.at[1])
      .map((anchor) => ({ ...anchor, y: anchor.at[1] }));
    // Push names apart, then back up if the column runs past the bottom.
    rows.forEach((row, index) => {
      const above = rows[index - 1];
      row.y = Math.max(row.y, above ? above.y + LABEL_STEP : 16);
    });
    for (let index = rows.length - 1; index >= 0; index -= 1) {
      const row = rows[index];
      const below = rows[index + 1];
      if (row) row.y = Math.min(row.y, below ? below.y - LABEL_STEP : height - 18);
    }

    const edge = side === "left" ? 0 : width;
    const inner = side === "left" ? LABEL_ROOM.left - 4 : width - LABEL_ROOM.right + 4;
    ctx.textAlign = side === "left" ? "left" : "right";
    ctx.textBaseline = "alphabetic";
    for (const { id, at, y } of rows) {
      const slot = this.slot(id);
      const active = input?.active === id;
      const color = mix(mix("#4f6a60", INK, Math.max(slot.paint, active ? 1 : 0)), ALARM, slot.alarm);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = active ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(edge, y + 4.5);
      ctx.lineTo(inner, y + 4.5);
      ctx.lineTo(at[0], at[1]);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(at[0], at[1], 2.6, 0, Math.PI * 2);
      ctx.fill();
      const [code, name] = this.names(id);
      ctx.font = `650 13px ${this.family}`;
      ctx.fillText(code, edge, y);
      ctx.font = `450 11.5px ${this.family}`;
      ctx.fillText(name, edge, y + 17);
    }
  }

  /** Name of the part under the finger, where there is no room for a column. */
  private drawTag(id: PartId, [x, y]: [number, number]) {
    const { ctx, width } = this;
    const text = this.names(id).join(", ");
    ctx.font = `600 13px ${this.family}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const wide = ctx.measureText(text).width + 16;
    const left = Math.min(width - wide - 2, Math.max(2, x - wide / 2));
    const top = Math.max(2, y - 42);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.roundRect(left, top, wide, 26, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, left + 8, top + 13.5);
  }

  private drawAlarm([x, y]: [number, number], scale: number) {
    const { ctx } = this;
    if (this.drive > 0.05) {
      for (let puff = 0; puff < 3; puff += 1) {
        const life = (this.time * 0.7 + puff / 3) % 1;
        ctx.globalAlpha = (1 - life) * 0.75 * this.drive;
        ctx.beginPath();
        ctx.arc(
          x + Math.sin((life + puff) * 5) * 8 * scale,
          y - life * 58 * scale,
          (6 + life * 12) * scale,
          0,
          Math.PI * 2,
        );
        ctx.fillStyle = mix(STEEL, INK, 0.25);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    const r = 9;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = ALARM;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - r * 0.13, y - r * 0.55, r * 0.26, r * 0.65);
    ctx.fillRect(x - r * 0.13, y + r * 0.3, r * 0.26, r * 0.26);
  }
}

function area([left, top, right, bottom]: Box): number {
  return (right - left) * (bottom - top);
}
