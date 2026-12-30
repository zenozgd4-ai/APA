"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { PageHeading } from "@/components/page-heading";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { buildLabVariants } from "@/lib/engine/lab";
import type { RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
} from "@/lib/client-store";

export function LabWorkbench() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const [results, setResults] = useState<Record<string, RunResult>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState("");

  const variants = useMemo(() => buildLabVariants(spec), [spec]);

  async function runVariant(id: string, prompt: string) {
    if (!spec.task.trim()) {
      setError(t.noTask);
      return;
    }
    setRunning(id);
    setError("");
    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec, prompt }),
      });
      if (!response.ok) throw new Error("run failed");
      const data = (await response.json()) as RunResult;
      setResults((current) => ({ ...current, [id]: data }));
    } catch {
      setError(t.runError);
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t.lab}>{t.labIntro}</PageHeading>
      <Card>
        <CardHeader>
          <CardTitle>{t.task}</CardTitle>
        </CardHeader>
        <CardContent>
          <Textarea
            aria-label={t.task}
            value={spec.task}
            onChange={(event) => writeDraft({ ...spec, task: event.target.value })}
            placeholder={t.taskPlaceholder}
            className="min-h-24"
          />
        </CardContent>
      </Card>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {variants.map((variant) => (
          <Card key={variant.id}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle>{variant.name[locale]}</CardTitle>
              <span className="text-lg font-semibold tabular-nums">{variant.score}</span>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div
                className="meter"
                role="img"
                aria-label={`${t.score}: ${variant.score} / 100`}
                style={{
                  ["--paint" as string]:
                    variant.score >= 80
                      ? "var(--teal)"
                      : variant.score >= 50
                        ? "var(--brass)"
                        : "var(--oxide)",
                }}
              >
                <i style={{ width: `${variant.score}%` }} />
              </div>
              <pre tabIndex={0} className="output max-h-64 overflow-auto">
                {variant.prompt}
              </pre>
              <Button
                variant="start"
                className="self-start"
                onClick={() => runVariant(variant.id, variant.prompt)}
                disabled={running === variant.id}
              >
                {running === variant.id ? t.running : t.run}
              </Button>
              {results[variant.id] ? (
                <pre className="output">
                  {results[variant.id]?.text}
                </pre>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
