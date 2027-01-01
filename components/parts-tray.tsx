"use client";

import { Check, Circle, TriangleAlert } from "lucide-react";
import { useLocale } from "@/components/providers";
import { partPaint, RING_PAINT } from "@/lib/engine/accents";
import type { PartState } from "@/lib/engine/diagnose";
import { RING_PARTS, ringPartOf, type RingPartId } from "@/lib/engine/ring";
import { sentAsWritten } from "@/lib/engine/rules";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { PromptSpec, TechniqueId } from "@/lib/engine/types";

type PartsTrayProps = {
  spec: PromptSpec;
  states: Record<TechniqueId | "task", PartState>;
  active: RingPartId | null;
  onActive: (id: RingPartId | null) => void;
  onToggle: (id: TechniqueId) => void;
  onTask: () => void;
};

/** The ten techniques, grouped under the names of the ring pieces. */
export function PartsTray({ spec, states, active, onActive, onToggle, onTask }: PartsTrayProps) {
  const { locale, t } = useLocale();
  const stateText: Record<PartState, string> = {
    working: t.stateWorking,
    optional: t.stateOptional,
    empty: t.stateEmpty,
    needed: t.stateNeeded,
    off: t.stateOff,
  };
  const asWritten = sentAsWritten(spec);
  const stateMark = (state: PartState) =>
    state === "working" || state === "optional" ? (
      <Check className="icon" strokeWidth={1.5} aria-hidden="true" />
    ) : state === "empty" || state === "needed" ? (
      <TriangleAlert className="icon" strokeWidth={2} aria-hidden="true" />
    ) : (
      <Circle className="icon" strokeWidth={1.5} aria-hidden="true" />
    );
  const shown = active ? RING_PARTS.find((part) => part.id === active) : null;

  return (
    <section aria-labelledby="parts-title">
      <h2 id="parts-title" className="panel-title">
        {t.partsTitle}
      </h2>
      <p id="part-note" className="part-note">
        {shown ? (
          <>
            <strong>{shown.name[locale]}.</strong>{" "}
            {shown.id === "task"
              ? t.taskNote
              : shown.techniques.map((id) => TECHNIQUE_MAP[id].summary[locale]).join(" ")}
          </>
        ) : (
          t.partsAbout
        )}
      </p>
      <div className="parts-groups">
        {RING_PARTS.map((part) => (
          <div key={part.id} className="parts-group" data-piece={part.id}>
            <h3
              className="parts-group-name"
              style={{ ["--paint" as string]: RING_PAINT[part.id] }}
            >
              {part.name[locale]}
            </h3>
            <ul className="parts-tray">
              {part.id === "task" ? (
                <li>
                  <button
                    type="button"
                    className="part-button"
                    data-state={states.task}
                    data-active={active === "task"}
                    aria-describedby="part-note"
                    onClick={onTask}
                    onFocus={() => onActive("task")}
                    onBlur={() => onActive(null)}
                    onPointerEnter={() => onActive("task")}
                    onPointerLeave={() => onActive(null)}
                  >
                    <span className="swatch" style={{ ["--paint" as string]: partPaint("task") }} />
                    <span className="min-w-0">
                      <span className="part-name">{t.task}</span>
                      <span className="part-state">
                        {stateMark(states.task)}
                        {stateText[states.task]}
                      </span>
                    </span>
                  </button>
                </li>
              ) : (
                part.techniques.map((id) => (
                  <li key={id}>
                    <button
                      type="button"
                      className="part-button"
                      data-state={states[id]}
                      data-active={active === ringPartOf(id)}
                      aria-pressed={spec.techniques.includes(id)}
                      aria-describedby="part-note"
                      onClick={() => onToggle(id)}
                      onFocus={() => onActive(ringPartOf(id))}
                      onBlur={() => onActive(null)}
                      onPointerEnter={() => onActive(ringPartOf(id))}
                      onPointerLeave={() => onActive(null)}
                    >
                      <span className="swatch" style={{ ["--paint" as string]: partPaint(id) }} />
                      <span className="min-w-0">
                        <span className="part-name">{TECHNIQUE_MAP[id].name[locale]}</span>
                        <span className="part-state">
                          {asWritten && (id === "constraints" || id === "structured")
                            ? stateMark("off")
                            : stateMark(states[id])}
                          {asWritten && (id === "constraints" || id === "structured")
                            ? t.stateWaiting
                            : stateText[states[id]]}
                        </span>
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
