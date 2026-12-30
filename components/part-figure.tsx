"use client";

import { useEffect, useRef } from "react";
import { SAMPLE_TASKS } from "@/lib/engine/samples";
import type { TechniqueId } from "@/lib/engine/types";
import { drawPart } from "@/lib/machine/parts";

const SIZE = 132;
const FIGURE_SPEC = {
  ...(SAMPLE_TASKS[0] as (typeof SAMPLE_TASKS)[number]).spec("en"),
  outputFormat: "table" as const,
};

/** One painted part on its own, for the guide. */
export function PartFigure({ id }: { id: TechniqueId }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = SIZE * ratio;
    canvas.height = SIZE * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    drawPart(ctx, id, FIGURE_SPEC, { x: SIZE / 2 - 4, y: SIZE / 2, scale: 1.04, angle: -0.35 }, 1);
  }, [id]);

  return (
    <canvas ref={ref} aria-hidden="true" className="shrink-0" style={{ width: SIZE, height: SIZE }} />
  );
}
