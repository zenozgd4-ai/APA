"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { PageHeading } from "@/components/page-heading";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { assembleChain, defaultChain } from "@/lib/engine/chain";
import { createId } from "@/lib/engine/spec";
import type { ChainStep, RunResult } from "@/lib/engine/types";
import {
  getDraftSnapshot,
  getServerDraft,
  subscribeClientStore,
  writeDraft,
} from "@/lib/client-store";

export function ChainsWorkbench() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const [steps, setSteps] = useState<ChainStep[]>(() => defaultChain(locale));
  const [stepsLocale, setStepsLocale] = useState(locale);
  const [outputs, setOutputs] = useState<Record<string, RunResult>>({});
  const [runningId, setRunningId] = useState<string | null>(null);
  const [error, setError] = useState("");

  if (stepsLocale !== locale) {
    setStepsLocale(locale);
    setSteps(defaultChain(locale));
    setOutputs({});
  }

  const assembled = useMemo(() => assembleChain(spec, steps), [spec, steps]);

  async function runStep(index: number) {
    const step = assembled[index];
    if (!step) return;
    if (!spec.task.trim()) {
      setError(t.noTask);
      return;
    }
    setRunningId(step.id);
    setError("");
    const previous =
      index > 0 ? (outputs[assembled[index - 1]?.id ?? ""]?.text ?? "") : "";
    const prompt = step.prompt.replace(
      "<<<PREVIOUS_OUTPUT>>>",
      previous || t.previousOutput,
    );
    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec, prompt }),
      });
      if (!response.ok) throw new Error("run failed");
      const data = (await response.json()) as RunResult;
      setOutputs((current) => ({ ...current, [step.id]: data }));
    } catch {
      setError(t.runError);
    } finally {
      setRunningId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t.chains}>{t.chainIntro}</PageHeading>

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

      <ol>
        {assembled.map((step, index) => (
          <li key={step.id} className="chain-step">
            <div className="chain-rail" aria-hidden="true">
              <span>{index + 1}</span>
            </div>
            <Card className="mb-6">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle>{step.title || t.stepTitle}</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSteps((current) => current.filter((item) => item.id !== step.id))
                  }
                >
                  {t.remove}
                </Button>
              </CardHeader>
              <CardContent className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor={`title-${step.id}`}>{t.stepTitle}</Label>
                  <Input
                    id={`title-${step.id}`}
                    value={step.title}
                    onChange={(event) =>
                      setSteps((current) =>
                        current.map((item) =>
                          item.id === step.id
                            ? { ...item, title: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`instruction-${step.id}`}>{t.stepInstruction}</Label>
                  <Textarea
                    id={`instruction-${step.id}`}
                    value={step.instruction}
                    onChange={(event) =>
                      setSteps((current) =>
                        current.map((item) =>
                          item.id === step.id
                            ? { ...item, instruction: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </div>
                <pre tabIndex={0} className="output max-h-56 overflow-auto">
                  {step.prompt}
                </pre>
                <Button
                  variant="start"
                  className="justify-self-start"
                  onClick={() => runStep(index)}
                  disabled={runningId === step.id}
                >
                  {runningId === step.id ? t.running : t.run}
                </Button>
                {outputs[step.id] ? (
                  <pre className="output">{outputs[step.id]?.text}</pre>
                ) : null}
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <Button
        variant="outline"
        className="self-start"
        onClick={() =>
          setSteps((current) => [
            ...current,
            { id: createId(), title: "", instruction: "" },
          ])
        }
      >
        {t.addStep}
      </Button>
    </div>
  );
}
