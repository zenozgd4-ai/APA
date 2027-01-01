"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { useReading } from "@/components/attach-document";
import { CopyButton } from "@/components/copy-button";
import { PageHeading } from "@/components/page-heading";
import { useLocale } from "@/components/providers";
import { RunOutput } from "@/components/run-output";
import { TryCases } from "@/components/try-cases";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { emptyField, fillFields, filledSpec, firstValues } from "@/lib/engine/fields";
import { buildLabVariants } from "@/lib/engine/lab";
import { withTask } from "@/lib/engine/questions";
import type { RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
} from "@/lib/client-store";
import { requestRun, runErrorText } from "@/lib/run";

export function LabWorkbench() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const [results, setResults] = useState<Record<string, RunResult>>({});
  const [running, setRunning] = useState<string | null>(null);
  const reading = useReading();
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [trying, setTrying] = useState(false);
  const values = firstValues(spec);

  const variants = useMemo(() => buildLabVariants(spec), [spec]);

  async function runVariant(id: string, prompt: string) {
    if (!spec.task.trim()) {
      setError({ id, text: t.noTask });
      return;
    }
    const missing = emptyField(spec, values);
    if (missing) {
      setError({ id, text: t.fieldEmpty.replace("{name}", missing) });
      return;
    }
    setRunning(id);
    setError(null);
    try {
      const data = await requestRun(filledSpec(spec, values), fillFields(prompt, values));
      setResults((current) => ({ ...current, [id]: data }));
    } catch (cause) {
      setError({ id, text: runErrorText(cause, t) });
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
            onChange={(event) => writeDraft(withTask(spec, event.target.value))}
            placeholder={t.taskPlaceholder}
            className="min-h-24"
          />
        </CardContent>
      </Card>
      <TryCases
        // The answers belong to one task: another one starts afresh.
        key={`${locale} ${spec.task}`}
        spec={spec}
        variants={variants.filter(
          ({ id, asWritten }) => id === "naive" || (id === "full" && !asWritten),
        )}
        busy={running !== null || reading || trying}
        onChange={writeDraft}
        onBusy={setTrying}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {variants.map((variant) => variant.asWritten ? (
          <Card key={variant.id}>
            <CardHeader>
              <CardTitle>{variant.name[locale]}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">{t.labAsWritten}</p>
            </CardContent>
          </Card>
        ) : (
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
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{t.prompt}</h3>
                <CopyButton
                  size="sm"
                  text={fillFields(variant.prompt, values)}
                  label={`${t.copyPrompt}: ${variant.name[locale]}`}
                />
              </div>
              <pre tabIndex={0} className="output max-h-64 overflow-auto">
                {fillFields(variant.prompt, values)}
              </pre>
              <Button
                variant="start"
                className="self-start"
                onClick={() => runVariant(variant.id, variant.prompt)}
                disabled={running !== null || reading || trying}
              >
                {running === variant.id ? t.running : reading ? t.runWaits : t.run}
              </Button>
              {error?.id === variant.id ? (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {error.text}
                </p>
              ) : null}
              {results[variant.id] ? <RunOutput result={results[variant.id]!} /> : null}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
