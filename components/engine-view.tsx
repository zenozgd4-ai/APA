"use client";

import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import type { PartId } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import type { PromptSpec } from "@/lib/engine/types";
import { NAME_ORDER, partNames } from "@/lib/machine/parts";
import { EngineScene } from "@/lib/machine/scene";

type EngineViewProps = {
  spec: PromptSpec;
  states: Record<PartId, PartState>;
  score: number;
  /** A prompt is being run, so the engine turns whatever the switch says. */
  busy: boolean;
  /** Part in focus: the one pointed at, or else the pinned one. */
  active: PartId | null;
  pinned: PartId | null;
  onHover: (id: PartId | null) => void;
  onPin: (id: PartId | null) => void;
};

export function EngineView({
  spec,
  states,
  score,
  busy,
  active,
  pinned,
  onHover,
  onPin,
}: EngineViewProps) {
  const { locale, t } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const namesRef = useRef<HTMLUListElement>(null);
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
      if (!entry) return;
      const listed = namesRef.current?.offsetParent != null;
      next.resize(entry.contentRect.width, entry.contentRect.height, !listed);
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

  // A pinned part is let go by a press anywhere outside the engine.
  useEffect(() => {
    if (!pinned) return;
    const release = ({ target }: globalThis.MouseEvent) => {
      if (target instanceof Node && !rootRef.current?.contains(target)) onPin(null);
    };
    document.addEventListener("click", release);
    return () => document.removeEventListener("click", release);
  }, [pinned, onPin]);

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

  const partUnder = ({ nativeEvent }: MouseEvent) =>
    scene?.partAt(nativeEvent.offsetX, nativeEvent.offsetY) ?? null;
  const toggle = (id: PartId | null) => onPin(id === pinned ? null : id);

  return (
    <div ref={rootRef} className="engine-view">
      <div className="engine-stage">
        <div className="engine-picture">
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            onPointerMove={(event) => {
              if (event.pointerType === "mouse") onHover(partUnder(event));
            }}
            onPointerLeave={() => onHover(null)}
            onClick={(event) => toggle(partUnder(event))}
          />
        </div>
        <ul ref={namesRef} className="engine-names" aria-label={t.engineNames}>
          {NAME_ORDER.map((id) => {
            const [code, name] = partNames(id, locale);
            return (
              <li key={id}>
                <button
                  type="button"
                  className="engine-name"
                  data-state={states[id]}
                  data-active={active === id}
                  aria-pressed={pinned === id}
                  onClick={() => toggle(id)}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") onHover(id);
                  }}
                  onPointerLeave={() => onHover(null)}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible")) onHover(id);
                  }}
                  onBlur={() => onHover(null)}
                >
                  <strong>{code}</strong> <span>{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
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
