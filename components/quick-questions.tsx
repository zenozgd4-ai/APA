"use client";

import { useLocale } from "@/components/providers";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { asksAtLength, questionField, questionsFor } from "@/lib/engine/questions";
import { sentAsWritten } from "@/lib/engine/rules";
import type { PromptSpec } from "@/lib/engine/types";

/** What the model cannot guess about the person who asks. Every answer is optional. */
export function QuickQuestions({
  spec,
  onAnswer,
}: {
  spec: PromptSpec;
  onAnswer: (details: Record<string, string>) => void;
}) {
  const { locale, t } = useLocale();
  const questions = questionsFor(spec.task);
  if (questions.length === 0) return null;
  const long = asksAtLength(spec.task);

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="font-semibold">{t.questions}</legend>
      <p className="text-sm text-muted-foreground">
        {t.questionsNote} {sentAsWritten(spec) ? t.questionsNone : null}
      </p>
      {questions.map(({ id, ask }) => (
        <div key={id} className="grid gap-1.5">
          <Label htmlFor={questionField(id)} className="leading-snug">
            {ask[locale]}
          </Label>
          {long ? (
            <Textarea
              id={questionField(id)}
              value={spec.details?.[id] ?? ""}
              onChange={(event) => onAnswer({ ...spec.details, [id]: event.target.value })}
              maxLength={2000}
              className="max-h-60 min-h-16"
            />
          ) : (
            <Input
              id={questionField(id)}
              value={spec.details?.[id] ?? ""}
              onChange={(event) => onAnswer({ ...spec.details, [id]: event.target.value })}
              maxLength={300}
              autoComplete="off"
            />
          )}
        </div>
      ))}
    </fieldset>
  );
}
