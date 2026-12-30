/**
 * A small software renderer for turned and milled parts.
 *
 * Every part is a set of 2D outlines (y up, z towards the viewer) extruded along
 * the shaft (x). The camera only yaws, so the shaft stays level on screen and
 * the front face of each part reads as an ellipse.
 */
export type Point = [y: number, z: number];

export type Solid = {
  outline: Point[];
  x0: number;
  x1: number;
  paint?: string;
};

export type Placement = { x: number; y: number; scale: number; angle: number };

const YAW = 0.6;
const COS = Math.cos(YAW);
const SIN = Math.sin(YAW);
const CREASE = Math.cos((28 * Math.PI) / 180);

export const INK = "#14332d";
export const STEEL = "#a9bbb1";

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function mix(from: string, to: string, amount: number): string {
  const a = toRgb(from);
  const b = toRgb(to);
  const channel = (index: 0 | 1 | 2) =>
    Math.round(a[index] + (b[index] - a[index]) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

function project(place: Placement, x: number, y: number, z: number): [number, number] {
  return [place.x + place.scale * (x * COS - z * SIN), place.y - place.scale * y];
}

/** Horizontal distance on screen covered by `x` units along the shaft. */
export function alongShaft(x: number, scale: number): number {
  return x * COS * scale;
}

function rotate(points: Point[], angle: number): Point[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return points.map(([y, z]) => [y * c - z * s, y * s + z * c]);
}

function isCounterClockwise(points: Point[]): boolean {
  let area = 0;
  points.forEach(([y, z], index) => {
    const [ny, nz] = points[(index + 1) % points.length] ?? [0, 0];
    area += y * nz - ny * z;
  });
  return area > 0;
}

function tracePath(ctx: CanvasRenderingContext2D, points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
}

function shade(paint: string, ny: number, nz: number): string {
  const light = ny * 0.85 + nz * 0.35;
  if (light > 0.6) return mix(paint, "#ffffff", 0.32);
  if (light > 0.05) return mix(paint, INK, 0.1);
  if (light > -0.45) return mix(paint, INK, 0.28);
  return mix(paint, INK, 0.46);
}

export function drawSolid(
  ctx: CanvasRenderingContext2D,
  solid: Solid,
  place: Placement,
  paint: string,
  line: string,
) {
  const points = rotate(solid.outline, place.angle);
  const turn = isCounterClockwise(points) ? 1 : -1;
  const count = points.length;

  const sides = points.map((from, index) => {
    const to = points[(index + 1) % count] as Point;
    const dy = to[0] - from[0];
    const dz = to[1] - from[1];
    const length = Math.hypot(dy, dz) || 1;
    return { from, to, ny: (turn * dz) / length, nz: (-turn * dy) / length };
  });

  const order = sides
    .map((side, index) => ({ side, index }))
    .filter(({ side }) => side.nz > 0.01)
    .sort((a, b) => a.side.from[1] + a.side.to[1] - (b.side.from[1] + b.side.to[1]));

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (const { side, index } of order) {
    const { from, to } = side;
    const fill = shade(paint, side.ny, side.nz);
    const backFrom = project(place, solid.x0, from[0], from[1]);
    const backTo = project(place, solid.x0, to[0], to[1]);
    const frontTo = project(place, solid.x1, to[0], to[1]);
    const frontFrom = project(place, solid.x1, from[0], from[1]);

    tracePath(ctx, [backFrom, backTo, frontTo, frontFrom]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    ctx.strokeStyle = line;
    ctx.lineWidth = 1.4;
    tracePath(ctx, [backFrom, backTo]);
    ctx.stroke();

    const before = sides[(index - 1 + count) % count];
    const after = sides[(index + 1) % count];
    if (before && (before.nz <= 0.01 || before.ny * side.ny + before.nz * side.nz < CREASE)) {
      tracePath(ctx, [backFrom, frontFrom]);
      ctx.stroke();
    }
    if (after && (after.nz <= 0.01 || after.ny * side.ny + after.nz * side.nz < CREASE)) {
      tracePath(ctx, [backTo, frontTo]);
      ctx.stroke();
    }
  }

  facePolygon(ctx, place, points, solid.x1, paint, line, true);
}

/** Flat shape painted on a face at depth `x`. Points rotate with the part. */
export function facePolygon(
  ctx: CanvasRenderingContext2D,
  place: Placement,
  points: Point[],
  x: number,
  fill: string | null,
  line: string | null,
  alreadyRotated = false,
) {
  const turned = alreadyRotated ? points : rotate(points, place.angle);
  tracePath(
    ctx,
    turned.map(([y, z]) => project(place, x, y, z)),
  );
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

export function drawBall(
  ctx: CanvasRenderingContext2D,
  place: Placement,
  center: Point,
  x: number,
  radius: number,
  paint: string,
  line: string,
) {
  const [point] = rotate([center], place.angle);
  if (!point) return;
  const [cx, cy] = project(place, x, point[0], point[1]);
  const r = radius * place.scale;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = paint;
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + r * 0.25, cy - r * 0.32, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}

/* ---------- Outlines ---------- */

export function circle(radius: number, steps = 48, center: Point = [0, 0]): Point[] {
  return Array.from({ length: steps }, (_, index) => {
    const a = (index / steps) * Math.PI * 2;
    return [center[0] + Math.cos(a) * radius, center[1] + Math.sin(a) * radius];
  });
}

/** Clover outline with one lobe per branch. */
export function lobes(count: number, inner: number, outer: number): Point[] {
  const steps = 96;
  return Array.from({ length: steps }, (_, index) => {
    const a = (index / steps) * Math.PI * 2;
    const wave = (Math.cos(a * count) + 1) / 2;
    const radius = inner + (outer - inner) * Math.pow(wave, 0.7);
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

export function sprocket(teeth: number, root: number, tip: number): Point[] {
  const points: Point[] = [];
  const pitch = (Math.PI * 2) / teeth;
  const profile: [number, number][] = [
    [0, root],
    [0.3, root],
    [0.45, tip],
    [0.7, tip],
    [0.85, root],
  ];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    for (const [offset, radius] of profile) {
      const a = (tooth + offset) * pitch;
      points.push([Math.cos(a) * radius, Math.sin(a) * radius]);
    }
  }
  return points;
}

export function polygon(sides: number, radius: number, phase = 0): Point[] {
  return Array.from({ length: sides }, (_, index) => {
    const a = phase + (index / sides) * Math.PI * 2;
    return [Math.cos(a) * radius, Math.sin(a) * radius];
  });
}

/** Rectangle with clipped corners, centred on [y, z]. */
export function plate(height: number, width: number, clip: number, center: Point = [0, 0]): Point[] {
  const h = height / 2;
  const w = width / 2;
  const corners: Point[] = [
    [h - clip, w],
    [h, w - clip],
    [h, -w + clip],
    [h - clip, -w],
    [-h + clip, -w],
    [-h, -w + clip],
    [-h, w - clip],
    [-h + clip, w],
  ];
  return corners.map(([y, z]) => [y + center[0], z + center[1]]);
}
