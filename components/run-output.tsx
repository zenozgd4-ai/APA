"use client";

import { useLocale } from "@/components/providers";
import type { RunResult } from "@/lib/engine/types";
import { cn } from "@/lib/utils";

const PROVIDER_NAMES: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Claude",
  gemini: "Gemini",
};

/** A run's answer, always marked as a sample or as a real answer. */
export function RunOutput({
  result,
  id,
  className,
}: {
  result: RunResult;
  id?: string;
  className?: string;
}) {
  const { t } = useLocale();
  const live = result.mode === "live";
  const provider = result.provider ? (PROVIDER_NAMES[result.provider] ?? result.provider) : "";

  return (
    <div id={id} className="grid scroll-mt-24 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t.result}</h3>
        <span className="result-tag" data-live={live}>
          {live ? t.liveResult : t.sampleResult}
          {live && provider ? ` (${provider})` : ""}
        </span>
      </div>
      <div className={cn("output", className)} tabIndex={0}>
        {result.text}
      </div>
    </div>
  );
}
