"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useLocale } from "@/components/providers";
import { RING_PAINT } from "@/lib/engine/accents";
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

/** One annular piece. A wide half-angle leaves a small gap to its neighbours;
 * a narrow one leaves the ring visibly dispersed. */
function sectorPath(centre: number, half = 28.4, grow = 0, inner = R_IN): string {
  const rOut = R_OUT + grow;
  const rIn = inner - grow;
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

function inlayPath(centre: number, span = 24): string {
  const [x, y] = point(R_OUT - 9, centre - span);
  return `M ${x.toFixed(1)} ${y.toFixed(1)} ${arc(R_OUT - 9, centre - span, centre + span, 1)}`;
}

/** How far a piece sits from its seat, and how wide the gaps are. */
type RingPose = {
  offsets: Record<Exclude<RingPartId, "task">, number>;
  half: number;
  /** Inner edge of the pieces: far from Task while open, touching its
   * circle (R_CENTRE) once closed, so the closure is really applied. */
  inner: number;
  centre: number;
  /** 0 while open, 1 once the fasteners and glow are in. */
  lock: number;
};

const OPEN_OFFSET = 18;
const FAULT_OFFSET = 34;

function targetPose(
  faults: ReadonlySet<RingPartId>,
  closed: boolean,
): RingPose {
  const offsets = {} as RingPose["offsets"];
  for (const part of RING_PARTS) {
    if (part.id === "task") continue;
    offsets[part.id] = closed
      ? 0
      : faults.has(part.id)
        ? FAULT_OFFSET
        : OPEN_OFFSET;
  }
  return {
    offsets,
    half: closed ? 29.3 : 25,
    inner: closed ? R_CENTRE + 1 : R_IN,
    centre: closed ? 1 : 0.93,
    lock: closed ? 1 : 0,
  };
}

function easeOutBack(t: number): number {
  const c = 1.35;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}

type RingAnim = {
  from: RingPose;
  to: RingPose;
  started: number | null;
  total: number;
};

/** The pose at a moment of the travel between two resting poses. Pieces set
 * off one after another clockwise and land with a small snap; the lock
 * (fasteners and glow) lands last, once they have met. */
function poseAt(anim: RingAnim, now: number): RingPose {
  if (anim.started === null) return anim.from;
  const elapsed = now - anim.started;
  if (elapsed >= anim.total) return anim.to;
  const closing = anim.to.lock > anim.from.lock;
  const offsets = {} as RingPose["offsets"];
  RING_PARTS.filter((part) => part.id !== "task").forEach((part, index) => {
    const id = part.id as Exclude<RingPartId, "task">;
    const local = clamp01((elapsed - index * 55) / (anim.total - 275));
    const eased = closing ? easeOutBack(local) : 1 - Math.pow(1 - local, 3);
    offsets[id] =
      anim.from.offsets[id] + (anim.to.offsets[id] - anim.from.offsets[id]) * eased;
  });
  const smooth = 1 - Math.pow(1 - clamp01(elapsed / anim.total), 3);
  const lockLocal = closing
    ? clamp01((elapsed - anim.total * 0.58) / (anim.total * 0.42))
    : clamp01(elapsed / (anim.total * 0.4));
  return {
    offsets,
    half: anim.from.half + (anim.to.half - anim.from.half) * smooth,
    inner: anim.from.inner + (anim.to.inner - anim.from.inner) * smooth,
    centre: anim.from.centre + (anim.to.centre - anim.from.centre) * smooth,
    lock:
      anim.from.lock +
      (anim.to.lock - anim.from.lock) * (1 - Math.pow(1 - lockLocal, 3)),
  };
}

function clamp01(t: number): number {
  return Math.min(1, Math.max(0, t));
}

/** A clip polygon for the real button laid over each piece. */
function clipFor(id: RingPartId, offset = 0): string {
  if (id === "task") {
    return `circle(${(R_CENTRE / W) * 100}% at ${(CX / W) * 100}% ${(CY / H) * 100}%)`;
  }
  const centre = ANGLES[id];
  const [ox, oy] = point(1, centre);
  const dx = (ox - CX) * offset;
  const dy = (oy - CY) * offset;
  const pts: string[] = [];
  for (let a = centre - 30; a <= centre + 30; a += 10) {
    const [x, y] = point(R_OUT + 14, a);
    pts.push(`${(((x + dx) / W) * 100).toFixed(2)}% ${(((y + dy) / H) * 100).toFixed(2)}%`);
  }
  for (let a = centre + 30; a >= centre - 30; a -= 10) {
    const [x, y] = point(R_IN - 8, a);
    pts.push(`${(((x + dx) / W) * 100).toFixed(2)}% ${(((y + dy) / H) * 100).toFixed(2)}%`);
  }
  return `polygon(${pts.join(", ")})`;
}

function piecePaint(id: RingPartId): string {
  return RING_PAINT[id];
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
  const [focused, setFocused] = useState<RingPartId | null>(null);
  // The pose the ring is drawn in. It starts at its resting pose, so a ring
  // that is already closed on load does not replay the closure. Whenever
  // readiness changes it travels to the new resting pose: dispersed with
  // wide gaps while a fault remains, pieces moving in, gaps closing and
  // locking when the prompt becomes ready. Reduced motion goes straight to
  // the resting pose.
  const faultKey = RING_PARTS.filter(
    (part) => pieces[part.id].state === "fault",
  )
    .map((part) => part.id)
    .join(",");
  const target = targetPose(
    new Set(faultKey ? (faultKey.split(",") as RingPartId[]) : []),
    closed,
  );
  const poseKey = `${closed}:${faultKey}`;
  const [anim, setAnim] = useState<RingAnim | null>(null);
  const [now, setNow] = useState(0);
  const [seenKey, setSeenKey] = useState(poseKey);
  const [heldPose, setHeldPose] = useState<RingPose | null>(null);
  const [prevPose, setPrevPose] = useState<RingPose>(target);
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const livePose = anim ? poseAt(anim, now) : target;
  // During execution the six pieces and every label stay exactly still; only
  // the circle inside Task turns. Any change of readiness while running is
  // held back, so the pieces close and lock with Task only once execution
  // has finished and the prompt stands validated.
  const pose = running && heldPose ? heldPose : livePose;
  if (running && !heldPose) {
    setHeldPose(livePose);
    if (anim) setAnim(null);
    if (seenKey) setSeenKey("");
  }
  if (!running && poseKey !== seenKey) {
    setSeenKey(poseKey);
    // Start from where the pieces actually are (held pose, a travel already
    // under way, or the previous resting pose) — never from the new target,
    // which would make the closure jump instead of being applied.
    const from = heldPose ?? (anim ? livePose : prevPose);
    setPrevPose(target);
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setAnim(
      reduced
        ? null
        : {
            from,
            to: target,
            started: null,
            total: target.lock > from.lock ? 1050 : 650,
          },
    );
  }
  if (!running && heldPose && poseKey === seenKey) setHeldPose(null);

  useEffect(() => {
    if (!anim) return;
    let frame = 0;
    const step = (time: number) => {
      if (anim.started === null) {
        setAnim((current) =>
          current === anim ? { ...current, started: time } : current,
        );
      }
      setNow(time);
      const started = anim.started ?? time;
      if (time - started < anim.total) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [anim]);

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
  const status = running
    ? t.ringRunning
    : !spec.task.trim()
      ? t.ringNoTask
      : faults.length > 0
        ? t.ringToComplete.replace(
            "{name}",
            faults.map((part) => part.name[locale]).join(", "),
          )
        : pose.lock < 0.6
          ? t.ringClosing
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
    <div
      ref={rootRef}
      className="ring-view"
      data-closed={closed}
      data-running={running}
      data-closure={pose.lock.toFixed(2)}
      data-inner={pose.inner.toFixed(1)}
    >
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
          <g>
            {pose.lock > 0.01 ? (
              <ellipse
                cx={CX}
                cy={CY}
                rx={R_OUT + 7}
                ry={(R_OUT + 7) * TILT}
                fill="none"
                stroke="var(--teal)"
                strokeWidth={3}
                opacity={0.45 * pose.lock}
                className="ring-glow"
              />
            ) : null}
            {RING_PARTS.filter((part) => part.id !== "task").map((part) => {
              const id = part.id as Exclude<RingPartId, "task">;
              const piece = pieces[id];
              const angle = ANGLES[id];
              const [lx, ly] = point(163, angle);
              const [ox, oy] = point(1, angle);
              const offset = pose.offsets[id];
              const shift = `translate(${((ox - CX) * offset).toFixed(1)} ${((oy - CY) * offset).toFixed(1)})`;
              const [bx, by] = point(R_OUT - 4, angle + 24);
              return (
                <g
                  key={id}
                  className="ring-piece"
                  data-piece={id}
                  data-state={piece.state}
                  data-offset={offset.toFixed(1)}
                  transform={shift}
                >
                  {/* Dark side under the cream top gives the piece its
                      thickness while the ring is open. As the pieces close
                      and lock, that 3D side / shadow fades and rises away,
                      so the closed ring is flat. */}
                  {pose.lock < 0.99 ? (
                    <path
                      d={sectorPath(angle, pose.half, 0, pose.inner)}
                      transform={`translate(0 ${(11 * (1 - pose.lock)).toFixed(2)})`}
                      fill="var(--ink)"
                      opacity={(piece.state === "neutral" ? 0.45 : 0.9) * (1 - pose.lock)}
                      data-ring-depth={(1 - pose.lock).toFixed(2)}
                    />
                  ) : null}
                  <path
                    d={sectorPath(angle, pose.half, 0, pose.inner)}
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
                    d={inlayPath(angle, 19 + (pose.half - 25) * 1.16)}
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
            {pose.lock > 0.01
              ? [-60, 0, 60, 120, 180, 240].map((angle) => {
                  const [x, y] = point((pose.inner + R_OUT) / 2, angle);
                  return (
                    <circle
                      key={angle}
                      cx={x}
                      cy={y}
                      r={3 + 2.5 * pose.lock}
                      fill="var(--sheet)"
                      stroke="var(--ink-soft)"
                      strokeWidth={1.6}
                      opacity={pose.lock}
                      className="ring-fastener"
                    />
                  );
                })
              : null}
            {/* the task, in the middle: it grows to meet the pieces as they close */}
            <g
              transform={`translate(${CX} ${CY}) scale(${pose.centre.toFixed(3)}) translate(${-CX} ${-CY})`}
            >
            <g>
              {pose.lock < 0.99 ? (
                <ellipse
                  cx={CX}
                  cy={CY + 11 * (1 - pose.lock)}
                  rx={R_CENTRE}
                  ry={R_CENTRE * TILT}
                  fill="var(--ink)"
                  opacity={(pieces.task.state === "neutral" ? 0.45 : 0.9) * (1 - pose.lock)}
                  data-ring-depth={(1 - pose.lock).toFixed(2)}
                />
              ) : null}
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
              {/* No extra circle: the dots sit on the circle already drawn
                  above (rx R_CENTRE - 14) and travel along it while running,
                  so that same circle is the one that turns. The label and
                  the six pieces stay still. */}
              <g data-task-rotor={running || undefined}>
                {[0, 1, 2].map((index) => {
                  const angle = (index * 120 * Math.PI) / 180;
                  const rx = R_CENTRE - 14;
                  const ry = rx * TILT;
                  return (
                    <circle
                      key={index}
                      className="ring-task-dot"
                      cx={running && !reducedMotion ? CX : CX + rx * Math.cos(angle)}
                      cy={running && !reducedMotion ? CY : CY + ry * Math.sin(angle)}
                      r={6}
                      fill={
                        pieces.task.state === "fault"
                          ? "var(--oxide-deep)"
                          : "var(--teal)"
                      }
                      stroke="var(--sheet)"
                      strokeWidth={2}
                    >
                      {running && !reducedMotion ? (
                        <animateMotion
                          dur="1.6s"
                          repeatCount="indefinite"
                          path={`M ${rx} 0 A ${rx} ${ry} 0 1 1 ${-rx} 0 A ${rx} ${ry} 0 1 1 ${rx} 0 Z`}
                          begin={`${-(index * 1.6) / 3}s`}
                          keyPoints="0;1"
                          keyTimes="0;1"
                          calcMode="linear"
                        />
                      ) : null}
                    </circle>
                  );
                })}
              </g>
              <text
                x={CX}
                y={CY + 7}
                textAnchor="middle"
                className="ring-label"
                data-state={pieces.task.state}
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
          </g>
        </svg>
        {RING_PARTS.map((part) => (
          <button
            key={part.id}
            type="button"
            className="ring-button"
            style={{
              clipPath: clipFor(
                part.id,
                part.id === "task" ? 0 : pose.offsets[part.id],
              ),
            }}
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
      <p
        className={pose.lock > 0.6 ? "mt-3 ring-status ring-status-closed" : "mt-3 ring-status"}
        role="status"
      >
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
