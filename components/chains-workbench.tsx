"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useReading } from "@/components/attach-document";
import { CopyButton } from "@/components/copy-button";
import { FillFields } from "@/components/fill-fields";
import { PageHeading } from "@/components/page-heading";
import { useLocale } from "@/components/providers";
import { RunOutput } from "@/components/run-output";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { WrongSum } from "@/lib/engine/amounts";
import { assembleChain, defaultChain, fillPreviousOutput } from "@/lib/engine/chain";
import {
  emptyField,
  fieldId,
  fillFields,
  filledSpec,
  firstValues,
} from "@/lib/engine/fields";
import { withTask } from "@/lib/engine/questions";
import { createId } from "@/lib/engine/spec";
import { correctionPrompt } from "@/lib/engine/sums";
import type { ChainStep, RunResult } from "@/lib/engine/types";
import {
  getChainSnapshot,
  getDraftSnapshot,
  getServerChain,
  getServerDraft,
  subscribeClientStore,
  writeChain,
  writeDraft,
} from "@/lib/client-store";
import { requestRun, runErrorText } from "@/lib/run";

type Running = { index: number; all: boolean };

export function ChainsWorkbench() {
  const { locale, t } = useLocale();
  const spec = useSyncExternalStore(
    subscribeClientStore,
    () => getDraftSnapshot(locale),
    getServerDraft,
  );
  const steps = useSyncExternalStore(
    subscribeClientStore,
    () => getChainSnapshot(locale),
    getServerChain,
  );
  const [outputs, setOutputs] = useState<Record<string, RunResult>>({});
  const [running, setRunning] = useState<Running | null>(null);
  const reading = useReading();
  /** The step the error belongs to; null when it concerns the task. */
  const [error, setError] = useState<{ stepId: string | null; text: string } | null>(null);
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const taskRef = useRef<HTMLTextAreaElement>(null);
  const request = useRef<AbortController | null>(null);

  // Each language has its own steps, so the results of the other one go. The page itself stays:
  // it opens in English and then changes language, maybe after the visitor has started to type.
  const [resultsLocale, setResultsLocale] = useState(locale);
  if (resultsLocale !== locale) {
    setResultsLocale(locale);
    setOutputs({});
    setRunning(null);
    setError(null);
    setFinishedId(null);
    setResetOpen(false);
  }

  // Leaving the page or changing language stops the steps that have not run yet.
  useEffect(() => () => request.current?.abort(), [locale]);

  const assembled = useMemo(() => assembleChain(spec, steps), [spec, steps]);
  const changed = useMemo(
    () => JSON.stringify(steps) !== JSON.stringify(defaultChain(locale)),
    [steps, locale],
  );
  const lastId = assembled.at(-1)?.id;
  const values = firstValues(spec);

  function editStep(id: string, patch: Partial<ChainStep>) {
    writeChain(
      locale,
      steps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    );
  }

  function resetSteps() {
    writeChain(locale, null);
    setOutputs({});
    setFinishedId(null);
    setError(null);
    setResetOpen(false);
  }

  async function run(first: number, all: boolean) {
    if (!spec.task.trim()) {
      setError({ stepId: null, text: t.noTask });
      taskRef.current?.focus();
      return;
    }
    const missing = emptyField(spec, values);
    if (missing) {
      setError({ stepId: null, text: t.fieldEmpty.replace("{name}", missing) });
      document.getElementById(fieldId("chains", missing))?.focus();
      return;
    }
    const plan = all ? assembled : assembled.slice(first, first + 1);
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setFinishedId(null);
    if (all) setOutputs({});

    let previous = all ? "" : (outputs[assembled[first - 1]?.id ?? ""]?.text ?? "");
    for (const [offset, step] of plan.entries()) {
      setRunning({ index: first + offset, all });
      try {
        const result = await requestRun(
          filledSpec(spec, values),
          fillPreviousOutput(fillFields(step.prompt, values), previous || t.previousOutput),
          controller.signal,
        );
        previous = result.text;
        setOutputs((current) => ({ ...current, [step.id]: result }));
      } catch (cause) {
        if (controller.signal.aborted) {
          if (request.current === controller) setRunning(null);
          return;
        }
        setError({ stepId: step.id, text: runErrorText(cause, t) });
        setRunning(null);
        return;
      }
    }
    setRunning(null);
    if (all) setFinishedId(plan.at(-1)?.id ?? null);
  }

  /** The answer of one step, asked again with the right totals. */
  async function correct(index: number, sums: WrongSum[]) {
    const step = assembled[index]!;
    const output = outputs[step.id];
    if (!output) return;
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setRunning({ index, all: false });
    try {
      const previous = outputs[assembled[index - 1]?.id ?? ""]?.text || t.previousOutput;
      const prompt = fillPreviousOutput(fillFields(step.prompt, values), previous);
      const result = await requestRun(
        filledSpec(spec, values),
        correctionPrompt(prompt, output.text, sums, locale),
        controller.signal,
      );
      setOutputs((current) => ({ ...current, [step.id]: result }));
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError({ stepId: step.id, text: runErrorText(cause, t) });
      }
    }
    if (request.current === controller) setRunning(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t.chains}>{t.chainIntro}</PageHeading>

      <Card>
        <CardHeader>
          <CardTitle>{t.task}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <Textarea
            ref={taskRef}
            aria-label={t.task}
            value={spec.task}
            onChange={(event) => writeDraft(withTask(spec, event.target.value))}
            placeholder={t.taskPlaceholder}
            className="min-h-24"
          />
          <FillFields page="chains" spec={spec} onChange={writeDraft} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="start"
              onClick={() => run(0, true)}
              disabled={running !== null || reading || assembled.length === 0}
            >
              {running?.all
                ? `${t.step} ${running.index + 1} / ${assembled.length}…`
                : reading
                  ? t.runWaits
                  : t.runAll}
            </Button>
            <p role="status" className="text-sm">
              {finishedId && finishedId === lastId ? (
                <>
                  {t.chainDone}{" "}
                  <a href={`#result-${finishedId}`} className="font-semibold underline">
                    {t.finalResult}
                  </a>
                </>
              ) : null}
            </p>
          </div>
          {error && error.stepId === null ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error.text}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <ol>
        {assembled.map((step, index) => {
          const name = step.title || `${t.step} ${index + 1}`;
          const output = outputs[step.id];
          return (
            <li key={step.id} className="chain-step">
              <div className="chain-rail" aria-hidden="true">
                <span>{index + 1}</span>
              </div>
              <Card className="mb-6">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <CardTitle>{name}</CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={running !== null}
                    onClick={() =>
                      writeChain(
                        locale,
                        steps.filter((item) => item.id !== step.id),
                      )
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
                      onChange={(event) => editStep(step.id, { title: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor={`instruction-${step.id}`}>{t.stepInstruction}</Label>
                    <Textarea
                      id={`instruction-${step.id}`}
                      value={step.instruction}
                      onChange={(event) =>
                        editStep(step.id, { instruction: event.target.value })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{t.prompt}</h3>
                    <CopyButton
                      size="sm"
                      text={fillFields(step.prompt, values)}
                      label={`${t.copyPrompt}: ${name}`}
                    />
                  </div>
                  <pre tabIndex={0} className="output max-h-56 overflow-auto">
                    {fillFields(step.prompt, values)}
                  </pre>
                  <Button
                    variant="outline"
                    className="justify-self-start"
                    onClick={() => run(index, false)}
                    disabled={running !== null || reading}
                  >
                    {running?.index === index ? t.running : reading ? t.runWaits : t.run}
                  </Button>
                  {error?.stepId === step.id ? (
                    <p role="alert" className="text-sm font-medium text-destructive">
                      {error.text}
                    </p>
                  ) : null}
                  {output ? (
                    <RunOutput
                      id={`result-${step.id}`}
                      result={output}
                      busy={running !== null}
                      onCorrect={(sums) => correct(index, sums)}
                    />
                  ) : null}
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="outline"
          disabled={running !== null}
          onClick={() =>
            writeChain(locale, [...steps, { id: createId(), title: "", instruction: "" }])
          }
        >
          {t.addStep}
        </Button>
        {changed ? (
          <>
            <Button
              variant="ghost"
              disabled={running !== null}
              onClick={() => setResetOpen(true)}
            >
              {t.resetSteps}
            </Button>
            <p className="text-sm text-muted-foreground">{t.stepsSaved}</p>
          </>
        ) : null}
      </div>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.resetSteps}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">{t.resetStepsNote}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetOpen(false)}>
              {t.cancel}
            </Button>
            <Button onClick={resetSteps}>{t.resetStepsConfirm}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
