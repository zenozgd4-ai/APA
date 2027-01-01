"use client";

import { MiniRing } from "@/components/ring-view";
import type { RingPartId } from "@/lib/engine/ring";

/** The small ring with this piece in colour, for the guide. */
export function PartFigure({ part }: { part: RingPartId }) {
  return (
    <div className="shrink-0" style={{ width: 132 }}>
      <MiniRing highlight={part} />
    </div>
  );
}
