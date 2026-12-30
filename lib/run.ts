import type { PromptSpec, RunResult } from "./engine/types";
import type { Copy } from "./i18n";
import { getOwnKey } from "./own-key";

class RunError extends Error {
  constructor(
    readonly status: number,
    readonly refusal?: string,
  ) {
    super(`run failed: ${status}`);
  }
}

export async function requestRun(
  spec: PromptSpec,
  prompt: string,
  signal?: AbortSignal,
): Promise<RunResult> {
  const response = await fetch("/api/run", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      spec,
      prompt,
      own: getOwnKey() ?? undefined,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
    signal,
  });
  if (!response.ok) {
    const { refusal } = await response.json().catch(() => ({}));
    throw new RunError(response.status, refusal);
  }
  return (await response.json()) as RunResult;
}

/** What went wrong with a run, in words that say what to do next. */
export function runErrorText(cause: unknown, t: Copy): string {
  const { status, refusal } = cause instanceof RunError ? cause : { status: 0, refusal: "" };
  if (refusal === "key") return t.runKeyRefused;
  if (refusal === "credit") return t.runNoCredit;
  if (refusal === "long") return t.runTextTooLong;
  if (status === 429) return t.runLimit;
  if (status === 413) return t.runTooLong;
  if (status === 502) return t.runNoAnswer;
  return t.runError;
}
