"use client";

import { useLocale } from "@/components/providers";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  casesOf,
  fieldId,
  fieldNames,
  MAX_VALUE,
  withValue,
  type FieldPage,
} from "@/lib/engine/fields";
import type { PromptSpec } from "@/lib/engine/types";

/** One box for each {{place}} of the prompt. `index` is the case the values belong to. */
export function FieldInputs({
  page,
  spec,
  index = 0,
  onChange,
}: {
  page: FieldPage;
  spec: PromptSpec;
  index?: number;
  onChange: (spec: PromptSpec) => void;
}) {
  const values = casesOf(spec)[index]?.values;
  return fieldNames(spec).map((name) => (
    <div key={name} className="grid gap-1.5">
      <Label htmlFor={fieldId(page, name, index)} className="break-words leading-snug">
        {name}
      </Label>
      <Textarea
        id={fieldId(page, name, index)}
        value={values?.[name] ?? ""}
        onChange={(event) => onChange(withValue(spec, index, name, event.target.value))}
        maxLength={MAX_VALUE}
        className="max-h-60 min-h-16"
      />
    </div>
  ));
}

/** The texts that change each time a prompt is used again. */
export function FillFields({
  page,
  spec,
  onChange,
}: {
  page: FieldPage;
  spec: PromptSpec;
  onChange: (spec: PromptSpec) => void;
}) {
  const { t } = useLocale();
  if (fieldNames(spec).length === 0) return null;

  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="font-semibold">{t.fields}</legend>
      <p className="text-sm text-muted-foreground">{t.fieldsNote}</p>
      <FieldInputs page={page} spec={spec} onChange={onChange} />
    </fieldset>
  );
}
