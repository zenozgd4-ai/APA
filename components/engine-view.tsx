"use client";

import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import type { PartId } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import type { PromptSpec } from "@/lib/engine/types";
import { EngineScene } from "@/lib/machine/scene";

type EngineViewProps = {
  spec: PromptSpec;
  states: Record<PartId, PartState>;
  score: number;
  /** A prompt is being run, so the engine turns whatever the switch says. */
  busy: boolean;
  active: PartId | null;
  onActive: (id: PartId | null) => void;
};

export function EngineView({ spec, states, score, busy, active, onActive }: EngineViewProps) {
  const { t } = useLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<EngineScene | null>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new EngineScene(canvas, still);
    const size = new ResizeObserver(([entry]) => {
      if (entry) next.resize(entry.contentRect.width, entry.contentRect.height);
    });
    const sight = new IntersectionObserver(([entry]) => {
      if (entry) next.setVisible(entry.isIntersecting);
    });
    size.observe(box);
    sight.observe(box);
    setScene(next);
    return () => {
      size.disconnect();
      sight.disconnect();
      next.destroy();
    };
  }, []);

  const hasTask = states.task === "working";
  useEffect(() => {
    scene?.update({ spec, states, score, on, busy, active });
  }, [scene, spec, states, score, on, busy, active]);

  const faults = Object.values(states).filter(
    (state) => state === "empty" || state === "needed",
  ).length;
  const status = !hasTask
    ? on
      ? t.engineStopped
      : t.engineNoTask
    : !on
      ? t.engineReady
    : score < 50
      ? t.engineRough
      : score < 80 || faults > 0
        ? t.engineUneven
        : t.engineSmooth;

  const partUnder = ({ nativeEvent }: PointerEvent) =>
    scene?.partAt(nativeEvent.offsetX, nativeEvent.offsetY) ?? null;

  return (
    <div className="flex min-w-0 flex-col">
      <div className="engine-stage" aria-hidden="true">
        <canvas
          ref={canvasRef}
          onPointerMove={(event) => onActive(partUnder(event))}
          onPointerDown={(event) => onActive(partUnder(event))}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") onActive(null);
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-64" role="status">
          <strong className="font-semibold">{status}</strong>{" "}
          {faults > 0 ? (
            <span className="text-muted-foreground">
              {faults === 1 ? t.faultOne : t.faultMany.replace("{n}", String(faults))}
            </span>
          ) : null}
        </p>
        <Button variant="outline" onClick={() => setOn(!on)}>
          {on ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
          {on ? t.engineStop : t.engineStart}
        </Button>
      </div>
    </div>
  );
}
