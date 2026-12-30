"use client";

import type { ReactNode } from "react";
import { AttachDocument, ReadLink, sourceAnchor } from "@/components/attach-document";
import { useLocale } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PART_ORDER } from "@/lib/engine/accents";
import { createId } from "@/lib/engine/spec";
import { TECHNIQUE_MAP } from "@/lib/engine/techniques";
import type { OutputFormat, PromptSpec, TechniqueId } from "@/lib/engine/types";
import { partPaint } from "@/lib/machine/parts";

type Update = <K extends keyof PromptSpec>(key: K, value: PromptSpec[K]) => void;

function Group({
  id,
  action,
  children,
}: {
  id: TechniqueId;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <section className="grid gap-2" aria-labelledby={`settings-${id}`}>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 id={`settings-${id}`} className="flex items-center gap-2 text-sm font-semibold">
          <span className="swatch" style={{ ["--paint" as string]: partPaint(id) }} />
          {TECHNIQUE_MAP[id].name[locale]}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Settings for every fitted part that has some, in shaft order. */
export function TechniqueSettings({ spec, update }: { spec: PromptSpec; update: Update }) {
  const { t } = useLocale();

  function settingsFor(id: TechniqueId): ReactNode {
    switch (id) {
      case "role":
        return (
          <Group key={id} id={id}>
            <Textarea
              id="field-role"
              aria-label={t.role}
              value={spec.role}
              onChange={(event) => update("role", event.target.value)}
              placeholder={t.rolePlaceholder}
            />
          </Group>
        );
      case "rag":
        return (
          <Group
            key={id}
            id={id}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  update("documents", [...spec.documents, { id: createId(), title: "", body: "" }])
                }
              >
                {t.addSource}
              </Button>
            }
          >
            <p className="text-sm text-muted-foreground">{t.sourceNote}</p>
            <AttachDocument />
            {spec.documents.map((doc, index) => {
              const patch = (change: Partial<typeof doc>) =>
                update(
                  "documents",
                  spec.documents.map((item) => (item.id === doc.id ? { ...item, ...change } : item)),
                );
              return (
                <div
                  key={doc.id}
                  id={sourceAnchor(doc.id)}
                  className="grid min-w-0 scroll-mt-24 gap-2 pb-2"
                >
                  <div className="flex gap-2">
                    <Input
                      aria-label={t.sourceTitle}
                      value={doc.title}
                      placeholder={t.sourceTitle}
                      onChange={(event) => patch({ title: event.target.value })}
                    />
                    <Button
                      variant="ghost"
                      onClick={() =>
                        update(
                          "documents",
                          spec.documents.filter((item) => item.id !== doc.id),
                        )
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                  <Textarea
                    id={index === 0 ? "field-rag" : undefined}
                    aria-label={t.sourceBody}
                    value={doc.body}
                    placeholder={t.sourceBody}
                    onChange={(event) => patch({ body: event.target.value })}
                    className="max-h-72"
                  />
                  <ReadLink doc={doc} onRead={patch} />
                </div>
              );
            })}
          </Group>
        );
      case "fewShot":
        return (
          <Group
            key={id}
            id={id}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  update("examples", [...spec.examples, { id: createId(), input: "", output: "" }])
                }
              >
                {t.addExample}
              </Button>
            }
          >
            {spec.examples.map((example, index) => {
              const patch = (change: Partial<typeof example>) =>
                update(
                  "examples",
                  spec.examples.map((item) =>
                    item.id === example.id ? { ...item, ...change } : item,
                  ),
                );
              return (
                <div key={example.id} className="grid gap-2 pb-2">
                  <div className="flex gap-2">
                    <Input
                      id={index === 0 ? "field-fewShot" : undefined}
                      aria-label={t.exampleInput}
                      value={example.input}
                      placeholder={t.exampleInput}
                      onChange={(event) => patch({ input: event.target.value })}
                    />
                    <Button
                      variant="ghost"
                      onClick={() =>
                        update(
                          "examples",
                          spec.examples.filter((item) => item.id !== example.id),
                        )
                      }
                    >
                      {t.remove}
                    </Button>
                  </div>
                  <Textarea
                    aria-label={t.exampleOutput}
                    value={example.output}
                    placeholder={t.exampleOutput}
                    onChange={(event) => patch({ output: event.target.value })}
                  />
                </div>
              );
            })}
          </Group>
        );
      case "tot":
        return (
          <Group key={id} id={id}>
            <label className="flex items-center justify-between gap-3 text-sm">
              {t.totBranches}
              <Input
                type="number"
                min={2}
                max={5}
                className="w-24"
                value={spec.totBranches}
                onChange={(event) => update("totBranches", Number(event.target.value) || 3)}
              />
            </label>
          </Group>
        );
      case "selfConsistency":
        return (
          <Group key={id} id={id}>
            <label className="flex items-center justify-between gap-3 text-sm">
              {t.consistencyRuns}
              <Input
                type="number"
                min={3}
                max={9}
                className="w-24"
                value={spec.consistencyRuns}
                onChange={(event) => update("consistencyRuns", Number(event.target.value) || 5)}
              />
            </label>
          </Group>
        );
      case "constraints":
        return (
          <Group
            key={id}
            id={id}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => update("constraints", [...spec.constraints, ""])}
              >
                {t.addConstraint}
              </Button>
            }
          >
            {spec.constraints.map((rule, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  aria-label={`${t.constraints} ${index + 1}`}
                  value={rule}
                  onChange={(event) =>
                    update(
                      "constraints",
                      spec.constraints.map((item, position) =>
                        position === index ? event.target.value : item,
                      ),
                    )
                  }
                />
                <Button
                  variant="ghost"
                  onClick={() =>
                    update(
                      "constraints",
                      spec.constraints.filter((_, position) => position !== index),
                    )
                  }
                >
                  {t.remove}
                </Button>
              </div>
            ))}
          </Group>
        );
      case "structured": {
        const formats: Record<OutputFormat, string> = {
          markdown: t.markdown,
          list: t.list,
          table: t.table,
          json: t.json,
          free: t.free,
        };
        return (
          <Group key={id} id={id}>
            <Select
              items={formats}
              value={spec.outputFormat}
              onValueChange={(value) => {
                if (typeof value === "string") update("outputFormat", value as OutputFormat);
              }}
            >
              <SelectTrigger className="w-full" aria-label={t.output}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(formats).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {spec.outputFormat === "json" ? (
              <Textarea
                aria-label={t.jsonSchema}
                value={spec.jsonSchema}
                onChange={(event) => update("jsonSchema", event.target.value)}
                className="min-h-28 font-mono text-xs md:text-xs"
              />
            ) : null}
          </Group>
        );
      }
      default:
        return null;
    }
  }

  const groups = PART_ORDER.filter(
    (id): id is TechniqueId => id !== "task" && spec.techniques.includes(id),
  )
    .map(settingsFor)
    .filter(Boolean);

  if (groups.length === 0) return null;
  return (
    <div className="grid gap-5">
      <h2 className="panel-title">{t.settings}</h2>
      {groups}
    </div>
  );
}
