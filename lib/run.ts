import type { PromptSpec, RunResult } from "./engine/types";
import type { Copy } from "./i18n";

class RunError extends Error {
  constructor(readonly status: number) {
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
    body: JSON.stringify({ spec, prompt }),
    signal,
  });
  if (!response.ok) throw new RunError(response.status);
  return (await response.json()) as RunResult;
}

/** What went wrong with a run, in words that say what to do next. */
export function runErrorText(cause: unknown, t: Copy): string {
  const status = cause instanceof RunError ? cause.status : 0;
  if (status === 429) return t.runLimit;
  if (status === 413) return t.runTooLong;
  if (status === 502) return t.runNoAnswer;
  return t.runError;
}
