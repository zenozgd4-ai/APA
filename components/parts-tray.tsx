"use client";

import { useEffect, useRef } from "react";
import { useLocale } from "@/components/providers";
import { SHAFT_ORDER, type PartId } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { PromptSpec, TechniqueId } from "@/lib/engine/types";
import { drawPart } from "@/lib/machine/parts";

const ICON = 52;

function PartIcon({ id, spec, state }: { id: PartId; spec: PromptSpec; state: PartState }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ICON * ratio;
    canvas.height = ICON * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, ICON, ICON);
    const paint = state === "working" || state === "optional" ? 1 : 0;
    const place = { x: ICON / 2 - 2, y: ICON / 2, scale: 0.4, angle: -0.35 };
    drawPart(ctx, id, spec, place, paint, state === "empty" ? 1 : 0);
  }, [id, spec, state]);

  return (
    <canvas ref={ref} aria-hidden="true" className="shrink-0" style={{ width: ICON, height: ICON }} />
  );
}

type PartsTrayProps = {
  spec: PromptSpec;
  states: Record<PartId, PartState>;
  active: PartId | null;
  onActive: (id: PartId | null) => void;
  onToggle: (id: TechniqueId) => void;
  onTask: () => void;
};

export function PartsTray({ spec, states, active, onActive, onToggle, onTask }: PartsTrayProps) {
  const { locale, t } = useLocale();
  const stateText: Record<PartState, string> = {
    working: t.stateWorking,
    optional: t.stateOptional,
    empty: t.stateEmpty,
    needed: t.stateNeeded,
    off: t.stateOff,
  };
  const shown = active && active !== "task" ? TECHNIQUE_MAP[active] : null;

  return (
    <section aria-labelledby="parts-title">
      <h2 id="parts-title" className="panel-title">
        {t.partsTitle}
      </h2>
      <p id="part-note" className="part-note">
        {shown ? (
          <>
            <strong>{shown.name[locale]}.</strong> {shown.summary[locale]}
          </>
        ) : active === "task" ? (
          <>
            <strong>{t.task}.</strong> {t.taskNote}
          </>
        ) : (
          t.partsAbout
        )}
      </p>
      <ul className="parts-tray">
        {SHAFT_ORDER.map((id) => (
          <li key={id}>
            <button
              type="button"
              className="part-button"
              data-state={states[id]}
              data-active={active === id}
              aria-pressed={id === "task" ? undefined : spec.techniques.includes(id)}
              aria-describedby="part-note"
              onClick={() => (id === "task" ? onTask() : onToggle(id))}
              onFocus={() => onActive(id)}
              onBlur={() => onActive(null)}
              onPointerEnter={() => onActive(id)}
              onPointerLeave={() => onActive(null)}
            >
              <PartIcon id={id} spec={spec} state={states[id]} />
              <span className="min-w-0">
                <span className="part-name">
                  {id === "task" ? t.task : TECHNIQUE_MAP[id].name[locale]}
                </span>
                <span className="part-state">{stateText[states[id]]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
