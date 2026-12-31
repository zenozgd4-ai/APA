"use client";

import { useEffect, useRef, useState } from "react";
import { FieldInputs } from "@/components/fill-fields";
import { useLocale } from "@/components/providers";
import { RunOutput } from "@/components/run-output";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  casesOf,
  emptyField,
  fieldId,
  fieldNames,
  fillFields,
  filledSpec,
  holdsExpected,
  MAX_CASES,
} from "@/lib/engine/fields";
import type { LabVariant } from "@/lib/engine/lab";
import type { PromptSpec, RunResult } from "@/lib/engine/types";
import { requestRun, runErrorText } from "@/lib/run";

/** The answers to one case, by variant. */
type Answers = Record<string, RunResult>;

/**
 * One good answer proves little. The same prompt is tried on several texts, next to the plain
 * request, and the answers that were known in advance are counted.
 */
export function TryCases({
  spec,
  variants,
  busy,
  onChange,
  onBusy,
}: {
  spec: PromptSpec;
  /** The plain request, then the prompt to try. */
  variants: LabVariant[];
  busy: boolean;
  onChange: (spec: PromptSpec) => void;
  onBusy: (busy: boolean) => void;
}) {
  const { locale, t } = useLocale();
  const [answers, setAnswers] = useState<Answers[]>([]);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const cases = casesOf(spec);
  const names = fieldNames(spec);

  // Leaving the page stops the runs that have not started yet.
  useEffect(() => () => request.current?.abort(), []);

  function edit(next: PromptSpec) {
    onChange(next);
    setAnswers([]);
    setError("");
  }

  async function tryAll() {
    const incomplete = cases.findIndex((item) => emptyField(spec, item.values));
    if (incomplete !== -1) {
      const name = emptyField(spec, cases[incomplete]!.values)!;
      setError(
        t.caseIncomplete.replace("{n}", String(incomplete + 1)).replace("{name}", name),
      );
      document.getElementById(fieldId("lab", name, incomplete))?.focus();
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    onBusy(true);
    setError("");
    setAnswers([]);
    const total = cases.length * variants.length;
    let done = 0;
    try {
      for (const [index, item] of cases.entries()) {
        for (const variant of variants) {
          setProgress(`${++done} / ${total}…`);
          const result = await requestRun(
            filledSpec(spec, item.values),
            fillFields(variant.prompt, item.values),
            controller.signal,
          );
          setAnswers((current) => {
            const next = [...current];
            next[index] = { ...next[index], [variant.id]: result };
            return next;
          });
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(runErrorText(cause, t));
    } finally {
      setProgress("");
      onBusy(false);
    }
  }

  const known = cases.flatMap((item, index) => (item.expected.trim() ? [index] : []));
  const finished =
    answers.length === cases.length && variants.every(({ id }) => answers.at(-1)?.[id]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t.cases}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          {names.length > 0 ? t.casesNote : t.casesNoField}
        </p>
        {names.length > 0 ? (
          <>
            <ol className="grid gap-5">
              {cases.map((item, index) => (
                <li key={index} className="grid min-w-0 gap-3 border-t border-input/50 pt-4">
                  <div className="flex min-h-8 items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {t.caseName} {index + 1}
                    </h3>
                    {cases.length > 1 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        aria-label={`${t.remove}: ${t.caseName} ${index + 1}`}
                        onClick={() =>
                          edit({ ...spec, cases: cases.filter((_, at) => at !== index) })
                        }
                      >
                        {t.remove}
                      </Button>
                    ) : null}
                  </div>
                  <FieldInputs page="lab" spec={spec} index={index} onChange={edit} />
                  <div className="grid gap-1.5">
                    <Label htmlFor={`expected-${index}`} className="leading-snug">
                      {t.caseExpected}
                    </Label>
                    <Input
                      id={`expected-${index}`}
                      value={item.expected}
                      maxLength={200}
                      autoComplete="off"
                      onChange={(event) =>
                        // The answers stay: only what they are compared with has changed.
                        onChange({
                          ...spec,
                          cases: cases.map((other, at) =>
                            at === index ? { ...other, expected: event.target.value } : other,
                          ),
                        })
                      }
                    />
                  </div>
                  {variants.map((variant) => {
                    const result = answers[index]?.[variant.id];
                    if (!result) return null;
                    return (
                      <div key={variant.id} className="grid min-w-0 gap-1">
                        <h4 className="text-sm font-semibold">
                          {variant.name[locale]}
                          {item.expected.trim() && result.mode === "live" ? (
                            <span
                              className={
                                holdsExpected(result.text, item.expected)
                                  ? "text-foreground"
                                  : "text-destructive"
                              }
                            >
                              {" "}
                              (
                              {holdsExpected(result.text, item.expected)
                                ? t.caseRight
                                : t.caseWrong}
                              )
                            </span>
                          ) : null}
                        </h4>
                        <RunOutput result={result} />
                      </div>
                    );
                  })}
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="start" onClick={tryAll} disabled={busy}>
                {progress ? `${t.running} ${progress}` : t.casesRun}
              </Button>
              <Button
                variant="outline"
                disabled={busy || cases.length >= MAX_CASES}
                onClick={() =>
                  edit({ ...spec, cases: [...cases, { values: {}, expected: "" }] })
                }
              >
                {t.caseAdd}
              </Button>
            </div>
            {error ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <div role="status">
              {finished && known.length > 0 && answers[0]?.[variants[0]!.id]?.mode === "live" ? (
                <ul className="grid gap-1">
                  {variants.map(({ id, name }) => (
                    <li key={id}>
                      {t.casesTotal
                        .replace("{name}", name[locale])
                        .replace(
                          "{n}",
                          String(
                            known.filter((index) =>
                              holdsExpected(
                                answers[index]?.[id]?.text ?? "",
                                cases[index]!.expected,
                              ),
                            ).length,
                          ),
                        )
                        .replace("{total}", String(known.length))}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
