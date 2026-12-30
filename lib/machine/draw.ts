/**
 * A small software renderer for turned and milled parts.
 *
 * Every solid is a 2D outline (y up, z towards the viewer) extruded along the
 * crankshaft (x). The camera only yaws, so shafts stay level on screen and the
 * end face of each round part reads as an ellipse.
 */
export type Point = [y: number, z: number];

export type Solid = {
  outline: Point[];
  x0: number;
  x1: number;
  paint?: string;
};

export type Placement = {
  x: number;
  y: number;
  scale: number;
  angle: number;
  /** Outline thickness in pixels. */
  weight: number;
};

const YAW = 0.6;
export const COS = Math.cos(YAW);
export const SIN = Math.sin(YAW);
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

function isConvex(points: Point[], turn: number): boolean {
  const count = points.length;
  return points.every(([y, z], index) => {
    const [ny, nz] = points[(index + 1) % count] as Point;
    const [my, mz] = points[(index + 2) % count] as Point;
    return turn * ((ny - y) * (mz - nz) - (nz - z) * (my - ny)) > -1e-6;
  });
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

  const seen = sides
    .map((side, index) => ({ side, index, fill: shade(paint, side.ny, side.nz) }))
    .filter(({ side }) => side.nz > 0.01);
  const convex = isConvex(points, turn);
  if (!convex) {
    // Teeth and lobes can cover each other, so the far ones go first.
    seen.sort((a, b) => a.side.from[1] + a.side.to[1] - (b.side.from[1] + b.side.to[1]));
  }

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const at = (x: number, [y, z]: Point) => project(place, x, y, z);

  // Neighbours of one shade share a path. On a convex outline nothing overlaps,
  // so all its edges can wait for one stroke at the end.
  let edges = new Path2D();
  const flush = () => {
    ctx.strokeStyle = line;
    ctx.lineWidth = place.weight;
    ctx.stroke(edges);
    edges = new Path2D();
  };
  let group = new Path2D();
  seen.forEach(({ side, index, fill }, position) => {
    const { from, to } = side;
    const backFrom = at(solid.x0, from);
    const backTo = at(solid.x0, to);
    group.moveTo(...backFrom);
    group.lineTo(...backTo);
    group.lineTo(...at(solid.x1, to));
    group.lineTo(...at(solid.x1, from));
    group.closePath();

    edges.moveTo(...backFrom);
    edges.lineTo(...backTo);
    const before = sides[(index - 1 + count) % count];
    const after = sides[(index + 1) % count];
    if (before && (before.nz <= 0.01 || before.ny * side.ny + before.nz * side.nz < CREASE)) {
      edges.moveTo(...backFrom);
      edges.lineTo(...at(solid.x1, from));
    }
    if (after && (after.nz <= 0.01 || after.ny * side.ny + after.nz * side.nz < CREASE)) {
      edges.moveTo(...backTo);
      edges.lineTo(...at(solid.x1, to));
    }

    if (convex && seen[position + 1]?.fill === fill) return;
    ctx.fillStyle = fill;
    ctx.fill(group);
    ctx.strokeStyle = fill;
    ctx.lineWidth = 0.8;
    ctx.stroke(group);
    group = new Path2D();
    if (!convex) flush();
  });
  if (convex) flush();

  facePolygon(ctx, place, points, solid.x1, paint, line, true);
}

/**
 * Thin toothed wheel. Its rim is swept as one dark shape instead of side by
 * side, which takes three drawing calls for any number of teeth.
 */
export function drawGear(
  ctx: CanvasRenderingContext2D,
  solid: Solid,
  place: Placement,
  paint: string,
  line: string,
) {
  const points = rotate(solid.outline, place.angle);
  const outlineAt = (x: number) => {
    const path = new Path2D();
    points.forEach(([y, z], index) => {
      if (index === 0) path.moveTo(...project(place, x, y, z));
      else path.lineTo(...project(place, x, y, z));
    });
    path.closePath();
    return path;
  };
  const steps = Math.max(2, Math.ceil(((solid.x1 - solid.x0) * COS * place.scale) / 1.5));
  const rim = new Path2D();
  for (let step = 0; step < steps; step += 1) {
    rim.addPath(outlineAt(solid.x0 + ((solid.x1 - solid.x0) * step) / steps));
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = line;
  ctx.lineWidth = place.weight;
  ctx.stroke(outlineAt(solid.x0));
  ctx.fillStyle = mix(paint, INK, 0.34);
  ctx.fill(rim);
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
    ctx.lineWidth = place.weight;
    ctx.stroke();
  }
}

/* ---------- Outlines ---------- */

export function circle(radius: number, steps = 48, center: Point = [0, 0]): Point[] {
  return Array.from({ length: steps }, (_, index) => {
    const a = (index / steps) * Math.PI * 2;
    return [center[0] + Math.cos(a) * radius, center[1] + Math.sin(a) * radius];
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
