import { SHAFT_ORDER, type PartId } from "@/lib/engine/accents";
import type { PromptSpec } from "@/lib/engine/types";
import { INK, STEEL, alongShaft, mix, type Placement } from "./draw";
import { drawPart, partFront } from "./parts";

const SHAFT_RADIUS = 9;
const REST_ANGLE = -0.35;
const RUN_SPEED = 2.6;

export type SceneInput = {
  spec: PromptSpec;
  running: boolean;
};

/** Animates the parts on the shaft. The loop sleeps whenever nothing moves. */
export class ShaftScene {
  private readonly ctx: CanvasRenderingContext2D;
  private seats = new Map<PartId, number>();
  private waits = new Map<PartId, number>();
  private input: SceneInput | null = null;
  private spin = 0;
  private speed = 0;
  private frame = 0;
  private last = 0;
  private width = 0;
  private height = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly still: boolean,
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    this.ctx = ctx;
    SHAFT_ORDER.forEach((id, index) => {
      this.seats.set(id, id === "task" ? 1 : 0);
      this.waits.set(id, index * 0.06);
    });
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
    this.input = input;
    if (this.still) {
      for (const id of SHAFT_ORDER) this.seats.set(id, this.target(id));
      this.draw();
      return;
    }
    // Sample runs answer at once, so a run always gives the shaft a push.
    if (input.running) this.speed = Math.max(this.speed, RUN_SPEED);
    this.wake();
  }

  destroy() {
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  private target(id: PartId): number {
    if (!this.input) return 0;
    return id === "task" || this.input.spec.techniques.includes(id) ? 1 : 0;
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = window.requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    let moving = false;

    for (const id of SHAFT_ORDER) {
      const wait = this.waits.get(id) ?? 0;
      if (wait > 0) {
        this.waits.set(id, wait - dt);
        moving = true;
        continue;
      }
      const seat = this.seats.get(id) ?? 0;
      const goal = this.target(id);
      const next = seat + (goal - seat) * (1 - Math.exp(-dt * 9));
      const settled = Math.abs(goal - next) < 0.002;
      this.seats.set(id, settled ? goal : next);
      if (!settled) moving = true;
    }

    const wanted = this.input?.running ? RUN_SPEED : 0;
    this.speed += (wanted - this.speed) * (1 - Math.exp(-dt * 1.6));
    if (this.speed > 0.02) {
      this.spin += this.speed * dt;
      moving = true;
    } else {
      this.speed = 0;
    }

    this.draw();
    this.frame = moving ? window.requestAnimationFrame(this.tick) : 0;
  };

  private draw() {
    if (!this.input || !this.width) return;
    const { ctx, width, height } = this;
    const { spec } = this.input;
    ctx.clearRect(0, 0, width, height);

    const column = width / SHAFT_ORDER.length;
    const scale = Math.min(column / 108, height / 262);
    const shaftY = height - 70 * scale;
    const looseY = 48 * scale;
    let shaftFrom = 0;

    SHAFT_ORDER.forEach((id, index) => {
      const seat = this.seats.get(id) ?? 0;
      const x = column * (index + 0.5);
      const front = x + alongShaft(partFront(id, spec), scale);
      const place: Placement = {
        x,
        y: looseY + (shaftY - looseY) * seat,
        scale: scale * (0.62 + 0.38 * seat),
        angle: REST_ANGLE + this.spin * seat - (1 - seat) * 1.1,
      };

      this.drawShaft(shaftFrom, front, shaftY, scale);
      if (seat < 0.5) {
        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = "#6d877d";
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 1 - seat * 2;
        ctx.beginPath();
        ctx.moveTo(x, place.y + 40 * scale);
        ctx.lineTo(x, shaftY - SHAFT_RADIUS * scale - 4);
        ctx.stroke();
        ctx.restore();
      }
      drawPart(ctx, id, spec, place, seat);
      shaftFrom = seat > 0.5 ? front : shaftFrom;
    });
    this.drawShaft(shaftFrom, width, shaftY, scale);
  }

  private drawShaft(from: number, to: number, y: number, scale: number) {
    if (to <= from) return;
    const { ctx } = this;
    const r = SHAFT_RADIUS * scale;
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
