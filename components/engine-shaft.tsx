"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/components/providers";
import { SHAFT_ORDER, type PartId } from "@/lib/engine/accents";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { PromptSpec, TechniqueId } from "@/lib/engine/types";
import { partPaint } from "@/lib/machine/parts";
import { ShaftScene } from "@/lib/machine/scene";

type EngineShaftProps = {
  spec: PromptSpec;
  running: boolean;
  recommended: TechniqueId[];
  active: PartId | null;
  onActive: (id: PartId | null) => void;
  onToggle: (id: TechniqueId) => void;
  onTask: () => void;
};

export function EngineShaft({
  spec,
  running,
  recommended,
  active,
  onActive,
  onToggle,
  onTask,
}: EngineShaftProps) {
  const { locale, t } = useLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ShaftScene | null>(null);
  const [described, setDescribed] = useState<PartId>("role");

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    if (!canvas || !box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new ShaftScene(canvas, still);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) next.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(box);
    // The scene owns the canvas, so it can only exist once the canvas is mounted.
    setScene(next);
    return () => {
      observer.disconnect();
      next.destroy();
    };
  }, []);

  useEffect(() => {
    scene?.update({ spec, running });
  }, [scene, spec, running]);

  function point(id: PartId) {
    setDescribed(id);
    onActive(id);
  }

  const technique = described === "task" ? null : TECHNIQUE_MAP[described];

  return (
    <div className="min-w-0">
      <div className="shaft-scroll">
        <div className="shaft">
          <div className="shaft-stage" aria-hidden="true">
            <canvas ref={canvasRef} />
          </div>
          <ul className="shaft-parts" aria-label={t.techniques}>
            {SHAFT_ORDER.map((id) => {
              const isTask = id === "task";
              const fitted = isTask || spec.techniques.includes(id);
              const suggested = !isTask && !fitted && recommended.includes(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className="shaft-part"
                    data-fitted={fitted}
                    data-active={active === id}
                    style={{ ["--paint" as string]: partPaint(id) }}
                    aria-pressed={isTask ? undefined : fitted}
                    aria-describedby="part-note"
                    onClick={() => (isTask ? onTask() : onToggle(id))}
                    onFocus={() => point(id)}
                    onBlur={() => onActive(null)}
                    onPointerEnter={() => point(id)}
                    onPointerLeave={() => onActive(null)}
                  >
                    <span className="shaft-name">
                      {isTask ? t.task : TECHNIQUE_MAP[id].name[locale]}
                    </span>
                    {suggested ? <span className="shaft-hint">{t.recommended}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p id="part-note" className="part-note">
        {technique ? (
          <>
            <strong>{technique.name[locale]}.</strong> {technique.summary[locale]}{" "}
            {technique.when[locale]}
          </>
        ) : (
          <>
            <strong>{t.task}.</strong> {t.taskNote}
          </>
        )}
      </p>
    </div>
  );
}
