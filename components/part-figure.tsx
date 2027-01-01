"use client";

import { MiniRing } from "@/components/ring-view";
import { ringPartOf } from "@/lib/engine/ring";
import type { TechniqueId } from "@/lib/engine/types";

/** The small ring with this technique's piece in colour, for the guide. */
export function PartFigure({ id }: { id: TechniqueId }) {
  return (
    <div className="shrink-0" style={{ width: 132 }}>
      <MiniRing highlight={ringPartOf(id)} />
    </div>
  );
}
