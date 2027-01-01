"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import type { GaugeId, PromptScore, Repair } from "@/lib/engine/types";

const FIRST = 4;

/** Everything that costs points, most valuable first, each with its own fix. */
export function Repairs({
  score,
  onRepair,
}: {
  score: PromptScore;
  onRepair: (repair: Repair) => void;
}) {
  const { t } = useLocale();
  const [all, setAll] = useState(false);
  const { repairs } = score;
  const passed = score.checks.filter((check) => check.passed);
  const names: Record<GaugeId, string> = {
    clarity: t.gaugeClarity,
    assembly: t.gaugeAssembly,
    reliability: t.gaugeReliability,
    load: t.gaugeLoad,
  };

  return (
    <section aria-labelledby="repairs-title">
      <h2 id="repairs-title" className="panel-title">
        {t.repairsTitle}
      </h2>
      {repairs.length === 0 ? (
        <p className="mt-2 text-muted-foreground">{t.repairsNone}</p>
      ) : (
        <ol className="mt-2 divide-y divide-input/50">
          {(all ? repairs : repairs.slice(0, FIRST)).map((repair) => (
            <li key={repair.id} className="flex items-start justify-between gap-4 py-4">
              <div className="min-w-0">
                <h3 className="font-semibold">{repair.title}</h3>
                <p className="text-sm text-muted-foreground">{repair.hint}</p>
                <p className="mt-0.5 text-sm">
                  {names[repair.gauge]}
                  {repair.gain > 0 ? (
                    <strong className="font-semibold">
                      {" "}
                      {t.repairGain.replace("{n}", String(repair.gain))}
                    </strong>
                  ) : null}
                </p>
              </div>
              <Button className="shrink-0" onClick={() => onRepair(repair)}>
                {repair.action}
              </Button>
            </li>
          ))}
        </ol>
      )}
      {repairs.length > FIRST ? (
        <Button variant="outline" size="sm" onClick={() => setAll(!all)}>
          {all ? t.repairsLess : t.repairsAll.replace("{n}", String(repairs.length))}
        </Button>
      ) : null}
      {passed.length > 0 ? (
        <details className="mt-4 text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
            {t.repairsPassed.replace("{n}", String(passed.length))}
          </summary>
          <ul className="mt-2 grid gap-1.5">
            {passed.map((check) => (
              <li key={check.id} className="flex gap-2">
                <Check className="icon" strokeWidth={1.5} aria-hidden="true" />
                {check.label}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
