"use client";

import { Dial, LOAD_ZONES, loadPosition } from "@/components/dial";
import { useLocale } from "@/components/providers";
import type { GaugeId, PromptScore } from "@/lib/engine/types";

const SMALL: GaugeId[] = ["clarity", "assembly", "reliability", "load"];

/** The overall score, and the four readings it is made of. */
export function Instruments({ score }: { score: PromptScore }) {
  const { locale, t } = useLocale();

  const text: Record<GaugeId, { name: string; about: string }> = {
    clarity: { name: t.gaugeClarity, about: t.gaugeClarityAbout },
    assembly: { name: t.gaugeAssembly, about: t.gaugeAssemblyAbout },
    reliability: { name: t.gaugeReliability, about: t.gaugeReliabilityAbout },
    load: { name: t.gaugeLoad, about: t.gaugeLoadAbout },
  };

  return (
    <div className="instruments">
      <div className="instrument instrument-main" style={{ gridArea: "main" }}>
        <Dial
          position={score.total}
          value={String(score.total)}
          label={`${t.score}: ${score.total} / 100`}
        />
        <div>
          <h2 className="panel-title">{t.score}</h2>
          <p className="text-sm text-muted-foreground">{t.scoreAbout}</p>
        </div>
      </div>
      {SMALL.map((id) => {
        const faults = score.checks.filter((check) => check.gauge === id && !check.passed).length;
        const load = id === "load";
        const value = load ? score.tokens.toLocaleString(locale) : String(score.gauges[id]);
        return (
          <div key={id} className="instrument" style={{ gridArea: id }}>
            <Dial
              position={load ? loadPosition(score.tokens) : score.gauges[id]}
              value={value}
              zones={load ? LOAD_ZONES : undefined}
              label={`${text[id].name}: ${value} ${load ? "tokens" : "/ 100"}`}
            />
            <div>
              <h3 className="font-semibold">{text[id].name}</h3>
              <p className="text-sm text-muted-foreground">{text[id].about}</p>
              <p className="gauge-state" data-ok={faults === 0}>
                {faults === 0
                  ? t.gaugeOk
                  : faults === 1
                    ? t.gaugeFaultOne
                    : t.gaugeFaultMany.replace("{n}", String(faults))}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
