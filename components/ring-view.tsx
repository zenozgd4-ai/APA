"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLocale } from "@/components/providers";
import { TECHNIQUE_PAINT } from "@/lib/engine/accents";
import {
  RING_PARTS,
  ringClosed,
  ringStates,
  type RingPartId,
} from "@/lib/engine/ring";
import type { PromptScore, PromptSpec, Repair } from "@/lib/engine/types";

const W = 560;
const H = 520;
const CX = 280;
const CY = 252;
const TILT = 0.94;
const R_IN = 104;
const R_OUT = 222;
const R_CENTRE = 88;

/** Clockwise from the top: Role, Context, Examples, Method, Rules, Format. */
const ANGLES: Record<Exclude<RingPartId, "task">, number> = {
  role: -90,
  context: -30,
  examples: 30,
  method: 90,
  rules: 150,
  format: 210,
};

function point(radius: number, degrees: number): [number, number] {
  const rad = (degrees * Math.PI) / 180;
  return [CX + radius * Math.cos(rad), CY + radius * TILT * Math.sin(rad)];
}

function arc(radius: number, from: number, to: number, sweep: 0 | 1): string {
  const [x, y] = point(radius, to);
  return `A ${radius} ${radius * TILT} 0 0 ${sweep} ${x.toFixed(1)} ${y.toFixed(1)}`;
}

/** One annular piece, with a small gap to its neighbours. */
function sectorPath(centre: number, grow = 0): string {
  const half = 28.4;
  const rOut = R_OUT + grow;
  const rIn = R_IN - grow;
  const [x1, y1] = point(rOut, centre - half);
  const [x2, y2] = point(rIn, centre + half);
  return [
    `M ${x1.toFixed(1)} ${y1.toFixed(1)}`,
    arc(rOut, centre - half, centre + half, 1),
    `L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
    arc(rIn, centre + half, centre - half, 0),
    "Z",
  ].join(" ");
}

function inlayPath(centre: number): string {
  const [x, y] = point(R_OUT - 9, centre - 24);
  return `M ${x.toFixed(1)} ${y.toFixed(1)} ${arc(R_OUT - 9, centre - 24, centre + 24, 1)}`;
}

/** A clip polygon for the real button laid over each piece. */
function clipFor(id: RingPartId): string {
  if (id === "task") {
    return `circle(${(R_CENTRE / W) * 100}% at ${(CX / W) * 100}% ${(CY / H) * 100}%)`;
  }
  const centre = ANGLES[id];
  const pts: string[] = [];
  for (let a = centre - 30; a <= centre + 30; a += 10) {
    const [x, y] = point(R_OUT + 14, a);
    pts.push(`${((x / W) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`);
  }
  for (let a = centre + 30; a >= centre - 30; a -= 10) {
    const [x, y] = point(R_IN - 8, a);
    pts.push(`${((x / W) * 100).toFixed(2)}% ${((y / H) * 100).toFixed(2)}%`);
  }
  return `polygon(${pts.join(", ")})`;
}

function piecePaint(id: RingPartId): string {
  const part = RING_PARTS.find((candidate) => candidate.id === id);
  const technique = part?.techniques[0];
  return technique ? TECHNIQUE_PAINT[technique] : "#4d6f65";
}

type RingViewProps = {
  spec: PromptSpec;
  score: PromptScore;
  running: boolean;
  active: RingPartId | null;
  pinned: RingPartId | null;
  onHover: (id: RingPartId | null) => void;
  onPin: (id: RingPartId | null) => void;
  onRepair: (repair: Repair) => void;
};

export function RingView({
  spec,
  score,
  running,
  active,
  pinned,
  onHover,
  onPin,
  onRepair,
}: RingViewProps) {
  const { locale, t } = useLocale();
  const rootRef = useRef<HTMLDivElement>(null);
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pieces = ringStates(spec, score);
  const closed = ringClosed(pieces);
  const spinning = running && closed;
  const [focused, setFocused] = useState<RingPartId | null>(null);

  // A pinned piece is let go by a press anywhere outside the ring.
  useEffect(() => {
    if (!pinned) return;
    const release = ({ target }: globalThis.MouseEvent) => {
      if (target instanceof Node && !rootRef.current?.contains(target)) onPin(null);
    };
    document.addEventListener("click", release);
    return () => document.removeEventListener("click", release);
  }, [pinned, onPin]);

  const faults = RING_PARTS.filter((part) => pieces[part.id].state === "fault");
  const improvements = score.repairs.filter(
    (repair) => !faults.some((part) => pieces[part.id].repair?.id === repair.id),
  ).length;
  const status = !spec.task.trim()
    ? t.ringNoTask
    : faults.length > 0
      ? t.ringToComplete.replace(
          "{name}",
          faults.map((part) => part.name[locale]).join(", "),
        )
      : improvements === 0
        ? t.ringReady
        : improvements === 1
          ? t.ringReadyImproveOne
          : t.ringReadyImproveMany.replace("{n}", String(improvements));

  const stateText = {
    fault: t.ringStateFault,
    fitted: t.ringStateFitted,
    neutral: t.ringStateNeutral,
  } as const;

  function press(id: RingPartId) {
    const piece = pieces[id];
    if (piece.state === "fault" && piece.repair) {
      onRepair(piece.repair);
      return;
    }
    onPin(id === pinned ? null : id);
  }

  return (
    <div ref={rootRef} className="ring-view">
      <div className="ring-stage">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="ring-picture"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={`${gradientId}-top`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--sheet)" />
              <stop offset="100%" stopColor="#e7efe4" />
            </linearGradient>
          </defs>
          <g className={spinning ? "ring-spin" : undefined}>
            {RING_PARTS.filter((part) => part.id !== "task").map((part) => {
              const id = part.id as Exclude<RingPartId, "task">;
              const piece = pieces[id];
              const angle = ANGLES[id];
              const [lx, ly] = point(163, angle);
              const [ox, oy] = point(1, angle);
              const shift =
                piece.state === "fault"
                  ? `translate(${((ox - CX) * 20).toFixed(1)} ${((oy - CY) * 20).toFixed(1)})`
                  : undefined;
              const [bx, by] = point(R_OUT - 4, angle + 24);
              return (
                <g key={id} className="ring-piece" transform={shift}>
                  {/* dark side, cream top: the piece has thickness */}
                  <path
                    d={sectorPath(angle)}
                    transform="translate(0 11)"
                    fill="var(--ink)"
                    opacity={piece.state === "neutral" ? 0.45 : 0.9}
                  />
                  <path
                    d={sectorPath(angle)}
                    fill={
                      piece.state === "fault"
                        ? "#f3d9d2"
                        : piece.state === "neutral"
                          ? "#d9e4d9"
                          : `url(#${gradientId}-top)`
                    }
                    stroke={
                      piece.state === "fault"
                        ? "var(--oxide-deep)"
                        : active === id || focused === id
                          ? "var(--ink)"
                          : "var(--ink-soft)"
                    }
                    strokeWidth={active === id || focused === id ? 3.4 : 1.8}
                  />
                  {/* a line of the colour its sections take in the prompt */}
                  <path
                    d={inlayPath(angle)}
                    fill="none"
                    stroke={piece.state === "fault" ? "var(--oxide-deep)" : piecePaint(id)}
                    strokeWidth={piece.state === "neutral" ? 4 : 9}
                    strokeLinecap="round"
                    opacity={piece.state === "neutral" ? 0.35 : 1}
                  />
                  <text
                    x={lx}
                    y={ly + 7}
                    textAnchor="middle"
                    className="ring-label"
                    data-state={piece.state}
                    opacity={spinning ? 0 : 1}
                  >
                    {part.name[locale]}
                  </text>
                  {piece.state === "fault" ? (
                    <g>
                      <circle cx={bx} cy={by} r={17} fill="var(--oxide-deep)" />
                      <text x={bx} y={by + 8} textAnchor="middle" className="ring-warn">
                        ⚠
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
            {/* fasteners where the pieces meet */}
            {[-60, 0, 60, 120, 180, 240].map((angle) => {
              const [x, y] = point((R_IN + R_OUT) / 2, angle);
              return (
                <circle
                  key={angle}
                  cx={x}
                  cy={y}
                  r={5}
                  fill="var(--sheet)"
                  stroke="var(--ink-soft)"
                  strokeWidth={1.6}
                />
              );
            })}
            {/* the task, in the middle */}
            <g className={running && !closed ? "ring-pulse" : undefined}>
              <ellipse
                cx={CX}
                cy={CY + 11}
                rx={R_CENTRE}
                ry={R_CENTRE * TILT}
                fill="var(--ink)"
                opacity={pieces.task.state === "neutral" ? 0.45 : 0.9}
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={R_CENTRE}
                ry={R_CENTRE * TILT}
                fill={
                  pieces.task.state === "fault" ? "#f3d9d2" : `url(#${gradientId}-top)`
                }
                stroke={
                  pieces.task.state === "fault"
                    ? "var(--oxide-deep)"
                    : active === "task" || focused === "task"
                      ? "var(--ink)"
                      : "var(--ink-soft)"
                }
                strokeWidth={active === "task" || focused === "task" ? 3.4 : 1.8}
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={R_CENTRE - 14}
                ry={(R_CENTRE - 14) * TILT}
                fill="none"
                stroke={pieces.task.state === "fault" ? "var(--oxide-deep)" : piecePaint("task")}
                strokeWidth={7}
                opacity={pieces.task.state === "fault" ? 1 : 0.85}
              />
              <text
                x={CX}
                y={CY + 7}
                textAnchor="middle"
                className="ring-label"
                data-state={pieces.task.state}
                opacity={spinning ? 0 : 1}
              >
                {RING_PARTS[0].name[locale]}
              </text>
              {pieces.task.state === "fault" ? (
                <g>
                  <circle cx={CX + 66} cy={CY - 62} r={17} fill="var(--oxide-deep)" />
                  <text x={CX + 66} y={CY - 54} textAnchor="middle" className="ring-warn">
                    ⚠
                  </text>
                </g>
              ) : null}
            </g>
          </g>
        </svg>
        {RING_PARTS.map((part) => (
          <button
            key={part.id}
            type="button"
            className="ring-button"
            style={{ clipPath: clipFor(part.id) }}
            aria-label={`${part.name[locale]}, ${stateText[pieces[part.id].state]}`}
            aria-pressed={pieces[part.id].state === "fault" ? undefined : pinned === part.id}
            onClick={() => press(part.id)}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") onHover(part.id);
            }}
            onPointerLeave={() => onHover(null)}
            onFocus={(event) => {
              if (event.currentTarget.matches(":focus-visible")) {
                setFocused(part.id);
                onHover(part.id);
              }
            }}
            onBlur={() => {
              setFocused(null);
              onHover(null);
            }}
          />
        ))}
      </div>
      <p className="mt-3" role="status">
        <strong className="font-semibold">{status}</strong>
      </p>
      <span className="sr-only">{t.ringNames}</span>
    </div>
  );
}

/** A small ring with one piece in colour, for the guide. */
export function MiniRing({ highlight }: { highlight: RingPartId }) {
  const gradientId = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="ring-mini"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${gradientId}-top`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--sheet)" />
          <stop offset="100%" stopColor="#e7efe4" />
        </linearGradient>
      </defs>
      {RING_PARTS.filter((part) => part.id !== "task").map((part) => {
        const id = part.id as Exclude<RingPartId, "task">;
        const on = id === highlight;
        return (
          <g key={id}>
            <path
              d={sectorPath(ANGLES[id])}
              transform="translate(0 11)"
              fill="var(--ink)"
              opacity={on ? 0.9 : 0.35}
            />
            <path
              d={sectorPath(ANGLES[id])}
              fill={on ? `url(#${gradientId}-top)` : "#d9e4d9"}
              stroke={on ? "var(--ink)" : "var(--ink-soft)"}
              strokeWidth={on ? 3 : 1.6}
            />
            <path
              d={inlayPath(ANGLES[id])}
              fill="none"
              stroke={piecePaint(id)}
              strokeWidth={on ? 12 : 5}
              strokeLinecap="round"
              opacity={on ? 1 : 0.35}
            />
          </g>
        );
      })}
      <ellipse cx={CX} cy={CY + 11} rx={R_CENTRE} ry={R_CENTRE * TILT} fill="var(--ink)" opacity={highlight === "task" ? 0.9 : 0.35} />
      <ellipse
        cx={CX}
        cy={CY}
        rx={R_CENTRE}
        ry={R_CENTRE * TILT}
        fill={highlight === "task" ? `url(#${gradientId}-top)` : "#d9e4d9"}
        stroke={highlight === "task" ? "var(--ink)" : "var(--ink-soft)"}
        strokeWidth={highlight === "task" ? 3 : 1.6}
      />
      <ellipse
        cx={CX}
        cy={CY}
        rx={R_CENTRE - 14}
        ry={(R_CENTRE - 14) * TILT}
        fill="none"
        stroke={piecePaint("task")}
        strokeWidth={7}
        opacity={highlight === "task" ? 1 : 0.35}
      />
    </svg>
  );
}
