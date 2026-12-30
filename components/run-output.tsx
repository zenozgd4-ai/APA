"use client";

import { lazy, Suspense } from "react";
import { useLocale } from "@/components/providers";
import type { RunResult } from "@/lib/engine/types";

const PROVIDER_NAMES: Record<string, string> = {
  openai: "OpenAI",
  anthropic: "Claude",
  gemini: "Gemini",
};

function PlainAnswer({ text }: { text: string }) {
  return (
    <div className="output" dir="auto">
      {text}
    </div>
  );
}

/** Loaded with the first answer. If it cannot load, the answer is shown as written. */
const Answer = lazy(() => import("./answer").catch(() => ({ default: PlainAnswer })));

/** JSON and XML are shown as written: their signs are not formatting. */
const DATA = /^\s*(\{\s*["}]|\[\s*[{"[\]]|<[a-z!?])/i;

/** A run's answer, always marked as a sample or as a real answer. */
export function RunOutput({ result, id }: { result: RunResult; id?: string }) {
  const { t } = useLocale();
  const live = result.mode === "live";
  const provider = result.provider ? (PROVIDER_NAMES[result.provider] ?? result.provider) : "";

  return (
    <div id={id} className="grid min-w-0 scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{t.result}</h3>
        <span className="result-tag" data-live={live}>
          {live ? t.liveResult : t.sampleResult}
          {live && provider ? ` (${provider})` : ""}
        </span>
      </div>
      {DATA.test(result.text) ? (
        <PlainAnswer text={result.text} />
      ) : (
        <Suspense fallback={<PlainAnswer text={result.text} />}>
          <Answer text={result.text} />
        </Suspense>
      )}
    </div>
  );
}
